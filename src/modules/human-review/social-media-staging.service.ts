import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, ValidationError } from "@/lib/errors";
import { uploadPermanentImage, validateImageBuffer } from "@/modules/media/cloudinary.service";

const STAGING_BUCKET = "ops-media";
const MAX_ATTEMPTS = 5;
const RETRY_DELAYS_MINUTES = [1, 5, 15, 60, 360];
const STALE_LOCK_MS = 10 * 60 * 1000;

export interface StagedMediaObject {
  path: string;
  mime_type?: string;
  width?: number | null;
  height?: number | null;
}

export interface UploadedPosterAsset {
  source_path: string;
  sha256: string;
  storage_provider: "cloudinary" | "supabase_fallback";
  public_id: string;
  pathname: string;
  permanent_url: string;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
  uploaded_at: string;
}

export interface MediaStagingMetadata {
  bucket?: string;
  objects?: StagedMediaObject[];
  preparation_version?: number;
  status?: "staged" | "processing" | "cleanup_pending" | "completed" | "failed";
  processed_version?: string;
  lock_id?: string | null;
  locked_at?: string | null;
  attempt_count?: number;
  max_attempts?: number;
  next_retry_at?: string | null;
  last_error?: string | null;
  cleanup_error?: string | null;
  cleaned_up_at?: string | null;
  processed_at?: string | null;
  storage_provider?: string | null;
  uploaded_assets?: UploadedPosterAsset[];
}

export function constantTimeTokenEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function validateStagingPath(
  recordId: string,
  preparationVersion: number,
  objectPath: string
): string {
  const trimmed = objectPath.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.startsWith("/")) {
    throw new ValidationError(`Invalid staging object path: "${objectPath}".`);
  }
  const expectedPrefix = `social-media/staging/${recordId}/v${preparationVersion}/`;
  if (!trimmed.startsWith(expectedPrefix)) {
    throw new ValidationError(
      `Staging path "${trimmed}" must reside under "${expectedPrefix}".`
    );
  }
  return trimmed;
}

export function checkSocialQaEligibility(input: {
  mediaUrls: string[];
  expectedCount: number;
  caption: string;
  hashtags: string[];
  blockingError?: string | null;
}): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (input.blockingError) reasons.push(input.blockingError);
  if (input.expectedCount <= 0 || input.mediaUrls.length < input.expectedCount) {
    reasons.push("Not all required posters have been uploaded.");
  }
  if (input.mediaUrls.some((u) => !/^https:\/\/.+/i.test(u))) {
    reasons.push("All media URLs must be permanent HTTPS URLs.");
  }
  if (!input.caption.trim()) {
    reasons.push("Final caption is missing.");
  }
  if (input.hashtags.length === 0) {
    reasons.push("At least one hashtag is required.");
  }
  return { eligible: reasons.length === 0, reasons };
}

async function deleteStagedObjectsSafely(
  recordId: string,
  preparationVersion: number,
  paths: string[]
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseAdmin();
  const safePaths = paths.filter((p) => {
    try {
      validateStagingPath(recordId, preparationVersion, p);
      return true;
    } catch {
      return false;
    }
  });
  if (safePaths.length === 0) return { ok: true };

  const { error } = await sb.storage.from(STAGING_BUCKET).remove(safePaths);
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function processStagedSocialMediaRecord(recordId: string): Promise<{
  record_id: string;
  outcome: "completed" | "cleanup_pending" | "retry_scheduled" | "failed" | "skipped";
  reason?: string;
  media_urls?: string[];
}> {
  const sb = getSupabaseAdmin();
  const { data: row, error: fetchErr } = await sb
    .from("social_media_posts")
    .select("*")
    .eq("id", recordId)
    .maybeSingle();

  if (fetchErr) throw new AppError("DB_ERROR", fetchErr.message, 500);
  if (!row) return { record_id: recordId, outcome: "skipped", reason: "Record not found." };

  if (row.status === "Approved" || row.status === "Rejected" || row.status === "Published") {
    return { record_id: recordId, outcome: "skipped", reason: `Record is ${row.status}.` };
  }

  const draft = ((row.preparation_draft as Record<string, unknown> | null) ?? {}) as Record<string, unknown>;
  const staging = (draft.media_staging as MediaStagingMetadata | undefined) ?? undefined;
  if (!staging || !Array.isArray(staging.objects) || staging.objects.length === 0) {
    return { record_id: recordId, outcome: "skipped", reason: "No media_staging objects present." };
  }

  const currentVersion = Number(row.preparation_version ?? 0);
  const stagingVersion = Number(staging.preparation_version ?? currentVersion);
  if (stagingVersion !== currentVersion) {
    return {
      record_id: recordId,
      outcome: "skipped",
      reason: `Stale staging version (${stagingVersion} != ${currentVersion}).`
    };
  }

  // Cleanup-only retry path: never re-upload to Cloudinary
  if (staging.status === "cleanup_pending") {
    const existingUrls = Array.isArray(row.media_urls) ? (row.media_urls as string[]) : [];
    if (existingUrls.length >= staging.objects.length) {
      const paths = staging.objects.map((o) => o.path);
      const del = await deleteStagedObjectsSafely(recordId, currentVersion, paths);
      const nextStaging: MediaStagingMetadata = {
        ...staging,
        status: del.ok ? "completed" : "cleanup_pending",
        cleanup_error: del.ok ? null : del.error ?? "Cleanup failed.",
        cleaned_up_at: del.ok ? new Date().toISOString() : null
      };
      await sb
        .from("social_media_posts")
        .update({
          preparation_draft: { ...draft, media_staging: nextStaging },
          updated_by: "media-worker"
        })
        .eq("id", recordId)
        .eq("preparation_version", currentVersion);

      return {
        record_id: recordId,
        outcome: del.ok ? "completed" : "cleanup_pending",
        media_urls: existingUrls
      };
    }
  }

  if (staging.status === "completed") {
    return { record_id: recordId, outcome: "skipped", reason: "Already completed." };
  }

  const attemptCount = Number(staging.attempt_count ?? 0);
  const maxAttempts = Number(staging.max_attempts ?? MAX_ATTEMPTS);

  if (staging.status === "failed") {
    if (attemptCount >= maxAttempts) {
      return { record_id: recordId, outcome: "skipped", reason: "Max retry attempts reached." };
    }
    if (staging.next_retry_at && new Date(staging.next_retry_at).getTime() > Date.now()) {
      return { record_id: recordId, outcome: "skipped", reason: "Retry backoff not elapsed." };
    }
  }

  if (staging.status === "processing" && staging.locked_at) {
    const lockedAge = Date.now() - new Date(staging.locked_at).getTime();
    if (!Number.isNaN(lockedAge) && lockedAge < STALE_LOCK_MS) {
      return { record_id: recordId, outcome: "skipped", reason: "Already locked by active worker." };
    }
  }

  // Acquire atomic lock
  const lockId = randomUUID();
  const nowIso = new Date().toISOString();
  const claimedStaging: MediaStagingMetadata = {
    ...staging,
    status: "processing",
    lock_id: lockId,
    locked_at: nowIso,
    attempt_count: attemptCount + 1,
    max_attempts: maxAttempts,
    last_error: null
  };

  const { data: claimedRow, error: claimErr } = await sb
    .from("social_media_posts")
    .update({
      preparation_draft: { ...draft, media_staging: claimedStaging },
      updated_by: "media-worker"
    })
    .eq("id", recordId)
    .eq("preparation_version", currentVersion)
    .select("*")
    .maybeSingle();

  if (claimErr) throw new AppError("DB_ERROR", claimErr.message, 500);
  if (!claimedRow) {
    return { record_id: recordId, outcome: "skipped", reason: "Concurrent version update prevented lock." };
  }

  const existingUploaded = new Map<string, UploadedPosterAsset>();
  for (const prev of staging.uploaded_assets ?? []) {
    if (prev.source_path && prev.sha256 && prev.permanent_url) {
      existingUploaded.set(`${prev.source_path}:${prev.sha256}`, prev);
    }
  }

  const uploadedAssets: UploadedPosterAsset[] = [];

  try {
    const bucketName = staging.bucket?.trim() || STAGING_BUCKET;
    if (bucketName !== STAGING_BUCKET) {
      throw new ValidationError(`Unauthorized staging bucket "${bucketName}".`);
    }

    for (let idx = 0; idx < staging.objects.length; idx++) {
      const obj = staging.objects[idx]!;
      const safePath = validateStagingPath(recordId, currentVersion, obj.path);

      const { data: blob, error: dlErr } = await sb.storage.from(STAGING_BUCKET).download(safePath);
      if (dlErr || !blob) {
        throw new AppError("STAGING_DOWNLOAD_ERROR", dlErr?.message || `Could not download ${safePath}`, 502);
      }

      const buffer = Buffer.from(await blob.arrayBuffer());
      const validated = validateImageBuffer(buffer, obj.mime_type);
      const sha256 = createHash("sha256").update(buffer).digest("hex");

      const cached = existingUploaded.get(`${safePath}:${sha256}`);
      if (cached) {
        uploadedAssets.push(cached);
        continue;
      }

      const fileName = safePath.split("/").pop() || `poster-${idx + 1}.png`;
      const stored = await uploadPermanentImage({
        type: "social_media",
        recordId,
        buffer,
        fileName,
        declaredMime: validated.mimeType,
        purpose: "poster"
      });

      uploadedAssets.push({
        source_path: safePath,
        sha256,
        storage_provider: stored.storage_provider,
        public_id: stored.public_id,
        pathname: stored.pathname,
        permanent_url: stored.permanent_url,
        mime_type: stored.mime_type,
        file_size: stored.file_size,
        width: stored.width,
        height: stored.height,
        uploaded_at: new Date().toISOString()
      });
    }

    // Verify preparation_version is still current before committing
    const { data: latestBeforeCommit } = await sb
      .from("social_media_posts")
      .select("id, preparation_version, preparation_draft, caption, hashtags")
      .eq("id", recordId)
      .single();

    if (!latestBeforeCommit || Number(latestBeforeCommit.preparation_version ?? 0) !== currentVersion) {
      return {
        record_id: recordId,
        outcome: "skipped",
        reason: "Preparation version changed during upload; aborting commit and retaining staged files."
      };
    }

    const latestDraft = ((latestBeforeCommit.preparation_draft as Record<string, unknown> | null) ?? {}) as Record<
      string,
      unknown
    >;
    if ((latestDraft.media_staging as MediaStagingMetadata | undefined)?.lock_id !== lockId) {
      return {
        record_id: recordId,
        outcome: "skipped",
        reason: "Worker lock was superseded."
      };
    }

    const permanentUrls = uploadedAssets.map((a) => a.permanent_url);
    const effectiveCaption =
      String(latestBeforeCommit.caption ?? "").trim() ||
      String(latestDraft.caption ?? "").trim();
    const effectiveHashtags =
      Array.isArray(latestBeforeCommit.hashtags) && latestBeforeCommit.hashtags.length > 0
        ? (latestBeforeCommit.hashtags as string[])
        : Array.isArray(latestDraft.hashtags)
          ? (latestDraft.hashtags as string[])
          : [];

    const qaCheck = checkSocialQaEligibility({
      mediaUrls: permanentUrls,
      expectedCount: staging.objects.length,
      caption: effectiveCaption,
      hashtags: effectiveHashtags
    });

    const committedAt = new Date().toISOString();
    const pendingCleanupStaging: MediaStagingMetadata = {
      ...claimedStaging,
      status: "cleanup_pending",
      processed_version: String(currentVersion),
      lock_id: null,
      locked_at: null,
      last_error: null,
      processed_at: committedAt,
      storage_provider: uploadedAssets[0]?.storage_provider ?? "cloudinary",
      uploaded_assets: uploadedAssets
    };

    const nextDraft = {
      ...latestDraft,
      poster_urls: permanentUrls,
      media_upload_status: "completed",
      media_staging: pendingCleanupStaging
    };

    const { data: committed, error: commitErr } = await sb
      .from("social_media_posts")
      .update({
        media_urls: permanentUrls,
        caption: effectiveCaption,
        hashtags: effectiveHashtags,
        preparation_draft: nextDraft,
        preparation_status: qaCheck.eligible ? "pending_qa" : "in_progress",
        prepared_at: row.prepared_at ?? committedAt,
        updated_by: "media-worker"
      })
      .eq("id", recordId)
      .eq("preparation_version", currentVersion)
      .select("id, media_urls, preparation_status, preparation_version")
      .single();

    if (commitErr || !committed) {
      throw new AppError("DB_COMMIT_ERROR", commitErr?.message || "Failed to commit permanent media URLs.", 500);
    }

    // Step 12: Read-back verification before deleting temporary staged objects
    const committedUrls = Array.isArray(committed.media_urls) ? (committed.media_urls as string[]) : [];
    const verified =
      committedUrls.length === permanentUrls.length &&
      permanentUrls.every((u, i) => committedUrls[i] === u);

    if (!verified) {
      throw new AppError("DB_VERIFY_ERROR", "Post-commit verification failed; retaining staged files.", 500);
    }

    // Step 13: Clean up temporary staged objects only after verified persistence
    const del = await deleteStagedObjectsSafely(
      recordId,
      currentVersion,
      staging.objects.map((o) => o.path)
    );

    const finalStaging: MediaStagingMetadata = {
      ...pendingCleanupStaging,
      status: del.ok ? "completed" : "cleanup_pending",
      cleanup_error: del.ok ? null : del.error ?? "Cleanup failed.",
      cleaned_up_at: del.ok ? new Date().toISOString() : null
    };

    await sb
      .from("social_media_posts")
      .update({
        preparation_draft: { ...nextDraft, media_staging: finalStaging },
        updated_by: "media-worker"
      })
      .eq("id", recordId)
      .eq("preparation_version", currentVersion);

    return {
      record_id: recordId,
      outcome: del.ok ? "completed" : "cleanup_pending",
      media_urls: permanentUrls
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Media staging processing failed.";
    const isPermanent = err instanceof ValidationError || attemptCount + 1 >= maxAttempts;
    const delayMins = RETRY_DELAYS_MINUTES[Math.min(attemptCount, RETRY_DELAYS_MINUTES.length - 1)] ?? 360;
    const nextRetryAt = isPermanent ? null : new Date(Date.now() + delayMins * 60_000).toISOString();

    const failedStaging: MediaStagingMetadata = {
      ...claimedStaging,
      status: "failed",
      lock_id: null,
      locked_at: null,
      last_error: errMsg,
      next_retry_at: nextRetryAt,
      uploaded_assets: uploadedAssets.length > 0 ? uploadedAssets : staging.uploaded_assets
    };

    await sb
      .from("social_media_posts")
      .update({
        preparation_draft: { ...draft, media_staging: failedStaging },
        ...(isPermanent ? { preparation_status: "failed" } : {}),
        updated_by: "media-worker"
      })
      .eq("id", recordId)
      .eq("preparation_version", currentVersion);

    return {
      record_id: recordId,
      outcome: isPermanent ? "failed" : "retry_scheduled",
      reason: errMsg
    };
  }
}

export async function sweepStagedSocialMediaPosts(limit = 10) {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("social_media_posts")
    .select("id, preparation_draft")
    .not("status", "in", '("Approved","Rejected","Published")')
    .limit(100);

  if (error) throw new AppError("DB_ERROR", error.message, 500);

  const candidates = ((data ?? []) as Array<{ id: string; preparation_draft: Record<string, unknown> | null }>)
    .filter((r) => {
      const st = (r.preparation_draft?.media_staging as MediaStagingMetadata | undefined)?.status;
      return st === "staged" || st === "cleanup_pending" || st === "failed" || st === "processing";
    })
    .slice(0, limit);

  const results = [];
  for (const c of candidates) {
    results.push(await processStagedSocialMediaRecord(c.id));
  }
  return results;
}
