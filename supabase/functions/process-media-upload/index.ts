// Supabase Edge Function: process-media-upload
// Processes queued external image URLs asynchronously with SSRF protection,
// reusable asset deduplication, signed Cloudinary upload, atomic DB persistence,
// persistence verification, and exponential backoff retries.

import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

type ContentType = "event" | "business" | "offer";

interface MediaUploadJob {
  id: string;
  record_id: string;
  content_type: ContentType;
  source_field: string;
  source_url: string;
  source_url_hash: string;
  source_version: number;
  status: string;
  attempt_count: number;
  max_attempts: number;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const FETCH_TIMEOUT_MS = 15_000;
const RETRY_DELAYS_MINUTES = [1, 5, 15, 60, 360];
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

class PermanentMediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermanentMediaError";
  }
}

class TransientMediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TransientMediaError";
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function tableName(type: ContentType): string {
  return type === "event" ? "events" : type === "business" ? "businesses" : "offers";
}

function folderName(type: ContentType): string {
  return type === "event" ? "events" : type === "business" ? "businesses" : "offers";
}

function isPrivateOrReservedIp(ip: string): boolean {
  const ipv4Match = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  const norm = ip.toLowerCase();
  if (norm === "::1" || norm === "::") return true;
  if (norm.startsWith("fe80:") || norm.startsWith("fc") || norm.startsWith("fd")) return true;
  if (norm.startsWith("::ffff:")) return isPrivateOrReservedIp(norm.slice(7));
  return false;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new PermanentMediaError("Invalid image URL syntax.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new PermanentMediaError("Only HTTP/HTTPS image URLs are supported.");
  }
  if (parsed.username || parsed.password) {
    throw new PermanentMediaError("Authenticated URLs with embedded credentials are not allowed.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new PermanentMediaError("Local or internal hostnames are blocked.");
  }
  if (isPrivateOrReservedIp(host)) {
    throw new PermanentMediaError("Private or reserved IP addresses are blocked.");
  }

  try {
    const aRecords = await Deno.resolveDns(host, "A").catch(() => []);
    const aaaaRecords = await Deno.resolveDns(host, "AAAA").catch(() => []);
    const ips = [...aRecords, ...aaaaRecords];
    if (ips.some((ip) => isPrivateOrReservedIp(ip))) {
      throw new PermanentMediaError("Image host resolved to a private or reserved IP address.");
    }
  } catch (err) {
    if (err instanceof PermanentMediaError) throw err;
  }

  return parsed;
}

function detectMagicMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const riff = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  const webp = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
  if (riff === "RIFF" && webp === "WEBP") return "image/webp";
  return null;
}

async function fetchAndValidateImage(rawUrl: string): Promise<{
  finalUrl: string;
  bytes: Uint8Array;
  mimeType: string;
}> {
  let currentUrl = rawUrl;
  let res: Response | null = null;

  for (let hop = 0; hop <= 3; hop++) {
    const parsed = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      res = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: { "User-Agent": "NeighbourhoodVoiceMediaWorker/1.0" }
      });
    } catch (err) {
      throw new TransientMediaError(err instanceof Error ? err.message : "Network timeout fetching image.");
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new PermanentMediaError("Redirect missing location header.");
      currentUrl = new URL(loc, parsed).toString();
      continue;
    }
    break;
  }

  if (!res) throw new TransientMediaError("No HTTP response received.");
  if (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 410) {
    throw new PermanentMediaError(`External image unavailable (HTTP ${res.status}).`);
  }
  if (!res.ok) {
    throw new TransientMediaError(`External image server returned HTTP ${res.status}.`);
  }

  const contentType = (res.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (contentType && contentType.startsWith("text/html")) {
    throw new PermanentMediaError("External URL returned HTML instead of an image.");
  }

  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength === 0 || buf.byteLength > MAX_IMAGE_BYTES) {
    throw new PermanentMediaError(`Image size (${buf.byteLength} bytes) exceeds 10 MB limit or is empty.`);
  }

  const detectedMime = detectMagicMime(buf);
  if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
    throw new PermanentMediaError("Unsupported image format. Only JPEG, PNG, and WebP are accepted.");
  }

  return { finalUrl: currentUrl, bytes: buf, mimeType: detectedMime };
}

async function sha1Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-1", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function uploadToCloudinary(params: {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  publicId: string;
  sourceUrl: string;
  fallbackBytes: Uint8Array;
  mimeType: string;
}) {
  const timestamp = Math.floor(Date.now() / 1000);
  const signString = `overwrite=true&public_id=${params.publicId}&timestamp=${timestamp}${params.apiSecret}`;
  const signature = await sha1Hex(signString);

  // Prefer remote URL fetch by Cloudinary; fall back to binary upload if origin blocks Cloudinary
  const attemptUpload = async (useBinary: boolean) => {
    const form = new FormData();
    if (useBinary) {
      form.append("file", new Blob([params.fallbackBytes as unknown as BlobPart], { type: params.mimeType }), "image");
    } else {
      form.append("file", params.sourceUrl);
    }
    form.append("public_id", params.publicId);
    form.append("overwrite", "true");
    form.append("timestamp", String(timestamp));
    form.append("api_key", params.apiKey);
    form.append("signature", signature);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${params.cloudName}/image/upload`, {
      method: "POST",
      body: form
    });
    const json = await res.json();
    return { ok: res.ok, status: res.status, json };
  };

  let resp = await attemptUpload(false);
  if (!resp.ok && resp.status >= 400 && resp.status < 500) {
    resp = await attemptUpload(true);
  }

  if (!resp.ok) {
    const errMsg = resp.json?.error?.message ?? `Cloudinary HTTP ${resp.status}`;
    if (resp.status === 429 || resp.status >= 500) {
      throw new TransientMediaError(`Cloudinary transient error: ${errMsg}`);
    }
    throw new PermanentMediaError(`Cloudinary rejected upload: ${errMsg}`);
  }

  const j = resp.json;
  if (j.resource_type !== "image" || !j.secure_url || !j.public_id) {
    throw new PermanentMediaError("Cloudinary response missing verified image metadata.");
  }

  return {
    asset_id: String(j.asset_id ?? ""),
    public_id: String(j.public_id),
    secure_url: String(j.secure_url),
    format: String(j.format ?? "jpg"),
    width: typeof j.width === "number" ? j.width : null,
    height: typeof j.height === "number" ? j.height : null,
    bytes: typeof j.bytes === "number" ? j.bytes : params.fallbackBytes.byteLength,
    etag: typeof j.etag === "string" ? j.etag : null
  };
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/api_secret=[^&\s]+/gi, "api_secret=[REDACTED]").slice(0, 500);
}

async function processSingleJob(
  sb: SupabaseClient,
  job: MediaUploadJob,
  cfg: { cloudName: string; apiKey: string; apiSecret: string },
  workerId: string
) {
  const tbl = tableName(job.content_type);
  const { data: record, error: recErr } = await sb
    .from(tbl)
    .select("id, image_url, permanent_image_url")
    .eq("id", job.record_id)
    .maybeSingle();

  if (recErr) throw new TransientMediaError(recErr.message);
  if (!record || (record.image_url ?? "").trim() !== job.source_url.trim()) {
    await sb
      .from("media_upload_jobs")
      .update({
        status: "cancelled",
        last_error: !record ? "Canonical record no longer exists." : "Source image_url changed.",
        locked_at: null,
        locked_by: null
      })
      .eq("id", job.id);
    return { job_id: job.id, status: "cancelled" };
  }

  // Step 4: Check for reusable verified Cloudinary asset by source_url_hash
  const { data: reusable } = await sb
    .from("canonical_assets")
    .select("cloudinary_asset_id, public_id, permanent_url, mime_type, file_size, width, height, etag")
    .eq("source_url_hash", job.source_url_hash)
    .eq("storage_provider", "cloudinary")
    .eq("lifecycle_status", "active")
    .limit(1)
    .maybeSingle();

  if (reusable?.permanent_url && reusable?.public_id) {
    const { data: rpcRes, error: rpcErr } = await sb.rpc("complete_media_upload_job", {
      p_job_id: job.id,
      p_content_type: job.content_type,
      p_record_id: job.record_id,
      p_expected_source_url: job.source_url,
      p_source_url_hash: job.source_url_hash,
      p_cloudinary_asset_id: reusable.cloudinary_asset_id ?? "",
      p_public_id: reusable.public_id,
      p_secure_url: reusable.permanent_url,
      p_mime_type: reusable.mime_type,
      p_file_size: reusable.file_size,
      p_width: reusable.width,
      p_height: reusable.height,
      p_etag: reusable.etag,
      p_actor: workerId
    });
    if (rpcErr) throw new TransientMediaError(rpcErr.message);
    return { job_id: job.id, status: "reused", result: rpcRes };
  }

  // Step 3: Validate external image
  const validated = await fetchAndValidateImage(job.source_url);

  // Step 5 & 6: Deterministic signed Cloudinary upload + response validation
  const publicId = `neighbourhood-voice/${folderName(job.content_type)}/${job.record_id}/${job.source_url_hash.slice(0, 16)}`;
  const uploaded = await uploadToCloudinary({
    ...cfg,
    publicId,
    sourceUrl: validated.finalUrl,
    fallbackBytes: validated.bytes,
    mimeType: validated.mimeType
  });

  // Step 7 & 8: Atomic persistence
  const { data: rpcRes, error: rpcErr } = await sb.rpc("complete_media_upload_job", {
    p_job_id: job.id,
    p_content_type: job.content_type,
    p_record_id: job.record_id,
    p_expected_source_url: job.source_url,
    p_source_url_hash: job.source_url_hash,
    p_cloudinary_asset_id: uploaded.asset_id,
    p_public_id: uploaded.public_id,
    p_secure_url: uploaded.secure_url,
    p_mime_type: validated.mimeType,
    p_file_size: uploaded.bytes,
    p_width: uploaded.width,
    p_height: uploaded.height,
    p_etag: uploaded.etag,
    p_actor: workerId
  });
  if (rpcErr) throw new TransientMediaError(rpcErr.message);
  if (rpcRes?.outcome === "cancelled") {
    return { job_id: job.id, status: "cancelled", result: rpcRes };
  }

  // Step 9: Verify database persistence
  const { data: verifiedRec } = await sb
    .from(tbl)
    .select("permanent_image_url, image_public_id")
    .eq("id", job.record_id)
    .single();
  if (verifiedRec?.permanent_image_url !== uploaded.secure_url) {
    throw new TransientMediaError("Post-commit verification failed: permanent_image_url mismatch.");
  }

  return { job_id: job.id, status: "completed", result: rpcRes };
}

Deno.serve(async (req: Request) => {
  const workerSecret = Deno.env.get("MEDIA_WORKER_SECRET") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";

  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const authorized =
    Boolean(token) &&
    ((workerSecret && constantTimeEqual(token, workerSecret)) ||
      (serviceKey && constantTimeEqual(token, serviceKey)));

  if (!authorized) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME") ?? "";
  const apiKey = Deno.env.get("CLOUDINARY_API_KEY") ?? "";
  const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET") ?? "";
  if (!cloudName || !apiKey || !apiSecret || !supabaseUrl || !serviceKey) {
    return new Response(
      JSON.stringify({
        error: "Missing required Cloudinary or Supabase secrets; pending jobs preserved without consuming retries."
      }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: { job_id?: string; limit?: number } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const sb = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const workerId = `edge-worker-${crypto.randomUUID().slice(0, 8)}`;

  const { data: claimed, error: claimErr } = await sb.rpc("claim_media_upload_jobs", {
    p_worker_id: workerId,
    p_limit: body.limit ?? 5,
    p_stale_minutes: 10,
    p_job_id: body.job_id ?? null
  });
  if (claimErr) {
    return new Response(JSON.stringify({ error: claimErr.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }

  const jobs = (claimed ?? []) as MediaUploadJob[];
  const outcomes: Array<Record<string, unknown>> = [];

  for (const job of jobs) {
    try {
      const res = await processSingleJob(sb, job, { cloudName, apiKey, apiSecret }, workerId);
      outcomes.push(res);
    } catch (err) {
      const msg = sanitizeErrorMessage(err);
      const isPermanent = err instanceof PermanentMediaError || job.attempt_count >= job.max_attempts;
      if (isPermanent) {
        await sb
          .from("media_upload_jobs")
          .update({
            status: "failed",
            last_error: msg,
            locked_at: null,
            locked_by: null
          })
          .eq("id", job.id);
        outcomes.push({ job_id: job.id, status: "failed", error: msg });
      } else {
        const delayMins = RETRY_DELAYS_MINUTES[Math.min(job.attempt_count - 1, RETRY_DELAYS_MINUTES.length - 1)] ?? 360;
        const nextRetry = new Date(Date.now() + delayMins * 60_000).toISOString();
        await sb
          .from("media_upload_jobs")
          .update({
            status: "retry_scheduled",
            next_retry_at: nextRetry,
            last_error: msg,
            locked_at: null,
            locked_by: null
          })
          .eq("id", job.id);
        outcomes.push({ job_id: job.id, status: "retry_scheduled", next_retry_at: nextRetry, error: msg });
      }
    }
  }

  return new Response(
    JSON.stringify({ worker_id: workerId, claimed_count: jobs.length, outcomes }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
