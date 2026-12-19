import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  AssetPurpose,
  destroyStoredImage,
  fetchSafeExternalImage,
  Stage2ContentType,
  StorageProvider,
  uploadPermanentImage
} from "@/modules/media/cloudinary.service";
import { extractQaDecision, invalidateQaInDraft } from "./qa.service";
import { ChannelStatus, PreparationStatus, PublishingChannel, QaDecisionRecord, WorkflowStatus } from "./workflow";

export interface Stage2Record {
  id: string;
  content_type: Stage2ContentType;
  title?: string;
  business_name?: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  category?: string;
  event_type?: string | null;
  business_category?: string;
  subcategory?: string | null;
  suburb: string | null;
  address?: string | null;
  venue?: string | null;
  event_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  expires_at?: string | null;
  timezone?: string | null;
  phone?: string | null;
  email?: string | null;
  website_url?: string | null;
  ticket_url?: string | null;
  is_free?: boolean | null;
  ticket_price?: number | null;
  booking_info?: string | null;
  organizer?: string | null;
  contact_information?: string | null;
  operating_hours?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  linkedin_url?: string | null;
  discount_info?: string | null;
  offer_terms?: string | null;
  redemption_instructions?: string | null;
  business_id?: string | null;
  tags?: string[] | null;
  source_url: string | null;
  image_alt_text?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  seo_keywords?: string | null;
  image_url: string | null;
  image_path: string | null;
  permanent_image_url: string | null;
  image_public_id: string | null;
  image_storage_provider: StorageProvider | null;
  batch_id: string | null;
  batch_name: string | null;
  status: WorkflowStatus;
  approved_at: string | null;
  approved_by: string | null;
  preparation_status: PreparationStatus;
  preparation_draft: Record<string, unknown> | null;
  original_snapshot: Record<string, unknown> | null;
  preparation_version: number;
  preparation_notes: string | null;
  prepared_at: string | null;
  prepared_by: string | null;
  committed_at: string | null;
  committed_by: string | null;
  website_status: ChannelStatus;
  facebook_status: ChannelStatus;
  instagram_status: ChannelStatus;
  email_status: ChannelStatus;
  is_published: boolean;
  published_url: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReadinessAssessment {
  is_approved: boolean;
  completeness: "complete" | "incomplete";
  text_status: "good" | "needs_improvement" | "missing";
  image_status: "permanent" | "external_only" | "temporary_url" | "missing";
  has_permanent_image: boolean;
  issues: string[];
  warnings?: string[];
  commit_eligible: boolean;
  channel_eligibility: Record<PublishingChannel, { eligible: boolean; reasons: string[] }>;
}

const TEMP_IMAGE_HOST_PATTERNS = [
  "oaidalleapiprodscus",
  "chatgpt.com/backend-api",
  "files.oaiusercontent.com",
  "cdn.discordapp.com",
  "tmp",
  "localhost",
  "127.0.0.1"
];

function tableName(type: Stage2ContentType): "events" | "businesses" | "offers" {
  if (type === "event") return "events";
  if (type === "business") return "businesses";
  return "offers";
}

function getEffectiveRecord(row: Stage2Record): Stage2Record {
  if (!row.preparation_draft) return row;
  return { ...row, ...row.preparation_draft } as Stage2Record;
}

export function getDisplayTitle(row: Stage2Record): string {
  return row.content_type === "business"
    ? row.business_name ?? "Untitled Business"
    : row.title ?? "Untitled";
}

export function assessRecordReadiness(
  type: Stage2ContentType,
  rawRow: Stage2Record,
  duplicateTitles?: Set<string>
): ReadinessAssessment {
  const row = getEffectiveRecord(rawRow);
  const issues: string[] = [];
  const is_approved = ["accepted", "preparing", "ready_to_publish"].includes(rawRow.status);

  if (!is_approved) {
    issues.push(`Record is not approved (workflow status: ${rawRow.status}).`);
  }

  const title = (type === "business" ? row.business_name : row.title)?.trim() ?? "";
  if (title.length < 3) {
    issues.push("Title/business name is missing or too short.");
  }
  if (duplicateTitles && title && duplicateTitles.has(title.toLowerCase())) {
    issues.push("Potential duplicate title detected in approved records.");
  }

  const desc = (row.description ?? "").trim();
  let text_status: ReadinessAssessment["text_status"] = "good";
  if (!desc) {
    text_status = "missing";
    issues.push("Description is missing.");
  } else if (desc.length < 25) {
    text_status = "needs_improvement";
    issues.push("Description is very short (< 25 characters) and needs rewriting.");
  }

  const warnings: string[] = [];
  const hasPermanentImage = Boolean(row.permanent_image_url);
  const externalUrl = (row.image_url ?? "").trim();
  let image_status: ReadinessAssessment["image_status"] = "missing";
  if (hasPermanentImage) {
    image_status = "permanent";
  } else if (externalUrl) {
    const lower = externalUrl.toLowerCase();
    if (TEMP_IMAGE_HOST_PATTERNS.some((p) => lower.includes(p)) || lower.includes("token=")) {
      image_status = "temporary_url";
      warnings.push("Optional: Image relies on a temporary or signed external URL; importing into permanent Cloudinary storage is recommended.");
    } else {
      image_status = "external_only";
      warnings.push("Optional: External image URL has not been imported into permanent Cloudinary storage yet.");
    }
  } else {
    image_status = "missing";
    warnings.push("Optional: Image is missing (content can still be committed and published without a Cloudinary image).");
  }

  const now = Date.now();
  if (type === "event") {
    if (!row.starts_at) {
      issues.push("Event start date/time (starts_at) is missing.");
    } else {
      const startMs = new Date(row.starts_at).getTime();
      if (Number.isNaN(startMs)) {
        issues.push("Event start date/time is invalid.");
      } else if (startMs < now) {
        issues.push("Event start date is in the past (expired).");
      }
      if (row.ends_at) {
        const endMs = new Date(row.ends_at).getTime();
        if (Number.isNaN(endMs) || endMs < startMs) {
          issues.push("Event end time must be after start time.");
        }
      }
    }
    if (!row.suburb && !row.venue && !row.address) {
      issues.push("Location details (suburb, venue, or address) are missing.");
    }
  } else if (type === "business") {
    if (!row.suburb && !row.address) {
      issues.push("Business suburb or address is missing.");
    }
    if (!row.phone && !row.email && !row.website_url) {
      issues.push("Business contact information (phone, email, or website) is missing.");
    }
  } else if (type === "offer") {
    if (!row.discount_info) {
      issues.push("Offer discount information is missing.");
    }
    if (row.expires_at && new Date(row.expires_at).getTime() < now) {
      issues.push("Offer has expired.");
    }
  }

  const completeness: "complete" | "incomplete" =
    title.length >= 3 && desc.length >= 25 && issues.length === 0
      ? "complete"
      : "incomplete";

  const baseReasons = issues.filter((i) => !i.includes("Potential duplicate"));
  const channel_eligibility: ReadinessAssessment["channel_eligibility"] = {
    website: {
      eligible: is_approved && baseReasons.length === 0,
      reasons: baseReasons
    },
    facebook: {
      eligible: is_approved && baseReasons.length === 0,
      reasons: baseReasons
    },
    instagram: {
      eligible: is_approved && hasPermanentImage && desc.length >= 25 && baseReasons.length === 0,
      reasons: hasPermanentImage ? baseReasons : [...baseReasons, "Instagram requires a permanent stored image."]
    },
    email: {
      eligible: is_approved && title.length >= 3 && desc.length >= 25 && baseReasons.length === 0,
      reasons: baseReasons
    }
  };

  return {
    is_approved,
    completeness,
    text_status,
    image_status,
    has_permanent_image: hasPermanentImage,
    issues,
    warnings,
    commit_eligible: is_approved && baseReasons.length === 0,
    channel_eligibility
  };
}

export async function getStage2Record(type: Stage2ContentType, id: string): Promise<Stage2Record> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from(tableName(type)).select("*").eq("id", id).maybeSingle();
  if (error) throw new AppError("DB_READ_ERROR", error.message, 500);
  if (!data) throw new NotFoundError(`${type} record ${id} not found.`);
  return { ...(data as Omit<Stage2Record, "content_type">), content_type: type };
}

export interface Stage2Filter {
  type?: Stage2ContentType | "all";
  batch_id?: string;
  batch_name?: string;
  preparation_status?: PreparationStatus;
  image_availability?: "permanent" | "external_only" | "missing";
  completeness?: "complete" | "incomplete";
  id?: string;
  approved_after?: string;
  event_date_from?: string;
  event_date_to?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export async function listApprovedForPreparation(filter: Stage2Filter = {}) {
  const sb = getSupabaseAdmin();
  const types: Stage2ContentType[] =
    !filter.type || filter.type === "all" ? ["event", "business", "offer"] : [filter.type];

  const rows: Array<Stage2Record & { readiness: ReadinessAssessment; qa: QaDecisionRecord }> = [];

  for (const t of types) {
    let query = sb
      .from(tableName(t))
      .select("*")
      .in("status", ["accepted", "preparing", "ready_to_publish"])
      .order("updated_at", { ascending: false });

    if (filter.id) query = query.eq("id", filter.id);
    if (filter.batch_id) query = query.eq("batch_id", filter.batch_id);
    if (filter.batch_name) query = query.ilike("batch_name", `%${filter.batch_name}%`);
    if (filter.preparation_status) query = query.eq("preparation_status", filter.preparation_status);
    if (filter.approved_after) query = query.gte("approved_at", filter.approved_after);
    if (t === "event" && filter.event_date_from) query = query.gte("starts_at", filter.event_date_from);
    if (t === "event" && filter.event_date_to) query = query.lte("starts_at", filter.event_date_to);
    if (filter.search) {
      const col = t === "business" ? "business_name" : "title";
      query = query.or(`${col}.ilike.%${filter.search}%,suburb.ilike.%${filter.search}%,description.ilike.%${filter.search}%`);
    }

    const { data, error } = await query;
    if (error) throw new AppError("DB_READ_ERROR", error.message, 500);

    const typed = ((data ?? []) as Array<Omit<Stage2Record, "content_type">>).map((r) => ({
      ...r,
      content_type: t
    }));

    const titleCounts = new Map<string, number>();
    for (const r of typed) {
      const key = getDisplayTitle(r).toLowerCase();
      titleCounts.set(key, (titleCounts.get(key) ?? 0) + 1);
    }
    const dupes = new Set([...titleCounts.entries()].filter(([, c]) => c > 1).map(([k]) => k));

    for (const r of typed) {
      const readiness = assessRecordReadiness(t, r, dupes);
      if (filter.image_availability === "permanent" && readiness.image_status !== "permanent") continue;
      if (
        filter.image_availability === "external_only" &&
        readiness.image_status !== "external_only" &&
        readiness.image_status !== "temporary_url"
      ) {
        continue;
      }
      if (filter.image_availability === "missing" && readiness.image_status !== "missing") continue;
      if (filter.completeness && readiness.completeness !== filter.completeness) continue;
      const qa = extractQaDecision(r.preparation_draft, r.preparation_version ?? 0);
      rows.push({ ...r, readiness, qa });
    }
  }

  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filter.page_size ?? 50));
  const offset = (page - 1) * pageSize;

  return {
    items: rows.slice(offset, offset + pageSize),
    total: rows.length,
    page,
    page_size: pageSize
  };
}

export async function inspectStage2Record(type: Stage2ContentType, id: string) {
  const row = await getStage2Record(type, id);
  const sb = getSupabaseAdmin();
  const { data: assets } = await sb
    .from("canonical_assets")
    .select("*")
    .eq("content_type", type)
    .eq("record_id", id)
    .order("created_at", { ascending: false });

  const original = (row.original_snapshot ?? row) as Record<string, unknown>;
  const draft = row.preparation_draft ?? {};
  const changed_fields = Object.keys(draft).filter(
    (k) => JSON.stringify(original[k] ?? null) !== JSON.stringify(draft[k] ?? null)
  );
  const readiness = assessRecordReadiness(type, row);

  return {
    record: row,
    original_content: original,
    proposed_draft: draft,
    effective_content: getEffectiveRecord(row),
    changed_fields,
    previous_image: (original.image_url as string | null) ?? null,
    proposed_image: row.permanent_image_url ?? row.image_url ?? null,
    readiness,
    qa: extractQaDecision(row.preparation_draft, row.preparation_version ?? 0),
    assets: assets ?? [],
    channel_statuses: {
      website: row.website_status,
      facebook: row.facebook_status,
      instagram: row.instagram_status,
      email: row.email_status
    }
  };
}

export async function listBatchPreparationSummaries(batchId?: string) {
  const sb = getSupabaseAdmin();
  let query = sb.from("batch_preparation_summary").select("*");
  if (batchId) query = query.eq("batch_id", batchId);
  const { data, error } = await query;
  if (error) throw new AppError("DB_READ_ERROR", error.message, 500);
  return data ?? [];
}

async function writeStage2Audit(
  actorLabel: string,
  action: string,
  resourceType: Stage2ContentType | "canonical_asset",
  resourceId: string,
  details: Record<string, unknown>
) {
  const sb = getSupabaseAdmin();
  await sb.from("audit_logs").insert({
    actor_type: actorLabel.startsWith("W0") || actorLabel.includes("agent") ? "agent" : "human",
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    metadata: { actor_label: actorLabel, ...details }
  });
}

export async function startPreparation(type: Stage2ContentType, id: string, actorLabel: string) {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc("start_content_preparation", {
    p_content_type: type,
    p_record_id: id,
    p_actor: actorLabel
  });
  if (error) {
    if (error.message.includes("not found")) throw new NotFoundError(error.message);
    if (error.message.includes("approved")) throw new ConflictError(error.message, "NOT_APPROVED");
    throw new AppError("STAGE2_START_ERROR", error.message, 500);
  }
  await writeStage2Audit(actorLabel, "stage2.preparation_started", type, id, {});
  return { ...(data as Omit<Stage2Record, "content_type">), content_type: type };
}

const COMMITTABLE_DRAFT_FIELDS = new Set([
  "title",
  "business_name",
  "short_description",
  "description",
  "category",
  "event_type",
  "business_category",
  "subcategory",
  "venue",
  "address",
  "suburb",
  "event_date",
  "start_time",
  "end_time",
  "starts_at",
  "ends_at",
  "expires_at",
  "timezone",
  "organizer",
  "contact_information",
  "contact_name",
  "phone",
  "email",
  "website_url",
  "ticket_url",
  "is_free",
  "ticket_price",
  "booking_info",
  "operating_hours",
  "facebook_url",
  "instagram_url",
  "linkedin_url",
  "discount_info",
  "offer_terms",
  "redemption_instructions",
  "source_url",
  "tags"
]);

// Stored inside preparation_draft jsonb until dedicated top-level columns are added.
const DRAFT_ONLY_METADATA_FIELDS = new Set([
  "image_alt_text",
  "seo_title",
  "seo_description",
  "seo_keywords"
]);

const ALLOWED_DRAFT_FIELDS = new Set([
  ...COMMITTABLE_DRAFT_FIELDS,
  ...DRAFT_ONLY_METADATA_FIELDS
]);

export async function updatePreparationDraft(
  type: Stage2ContentType,
  id: string,
  draftPatch: Record<string, unknown>,
  expectedVersion: number | null | undefined,
  notes: string | null | undefined,
  actorLabel: string
) {
  const existing = await getStage2Record(type, id);
  if (!["accepted", "preparing", "ready_to_publish"].includes(existing.status)) {
    throw new ConflictError(`Record must be approved before editing draft (status: ${existing.status}).`, "NOT_APPROVED");
  }

  const sanitized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(draftPatch)) {
    if (ALLOWED_DRAFT_FIELDS.has(k)) sanitized[k] = v;
  }

  const prevQa = extractQaDecision(existing.preparation_draft, existing.preparation_version ?? 0);
  const qaWasApproved = prevQa.status === "approved";
  if (qaWasApproved) {
    const inv = invalidateQaInDraft(existing.preparation_draft, "Draft modified in Stage 2");
    if (inv && inv._qa) {
      sanitized._qa = inv._qa;
    }
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc("update_preparation_draft", {
    p_content_type: type,
    p_record_id: id,
    p_draft: sanitized,
    p_expected_version: expectedVersion ?? null,
    p_notes: notes ?? null,
    p_actor: actorLabel
  });
  if (error) {
    if (error.message.includes("VERSION_CONFLICT")) {
      throw new ConflictError(error.message, "VERSION_CONFLICT");
    }
    throw new AppError("STAGE2_DRAFT_ERROR", error.message, 500);
  }

  await writeStage2Audit(actorLabel, "stage2.draft_updated", type, id, {
    fields: Object.keys(sanitized).filter((k) => k !== "_qa"),
    version: (data as Stage2Record).preparation_version,
    outcome: "success"
  });
  if (qaWasApproved) {
    await writeStage2Audit(actorLabel, "qa.invalidated", type, id, {
      version: (data as Stage2Record).preparation_version,
      reason: "Draft modified in Stage 2",
      outcome: "success"
    });
  }
  return { ...(data as Omit<Stage2Record, "content_type">), content_type: type };
}

export async function commitPreparedContent(
  type: Stage2ContentType,
  id: string,
  options: {
    expected_version?: number | null;
    channels?: Partial<Record<PublishingChannel, ChannelStatus>>;
    notes?: string;
  },
  actorLabel: string
) {
  const existing = await getStage2Record(type, id);
  if (!["accepted", "preparing", "ready_to_publish"].includes(existing.status)) {
    throw new ConflictError(`Record must be approved before committing (status: ${existing.status}).`, "NOT_APPROVED");
  }
  if (options.expected_version != null && existing.preparation_version !== options.expected_version) {
    throw new ConflictError(
      `Draft version conflict: expected ${options.expected_version}, current ${existing.preparation_version}.`,
      "VERSION_CONFLICT"
    );
  }

  const readiness = assessRecordReadiness(type, existing);
  if (!readiness.commit_eligible) {
    throw new ValidationError(`Record is not ready to commit: ${readiness.issues.join(" ")}`, {
      issues: readiness.issues
    });
  }

  const draft = existing.preparation_draft ?? {};
  const mergedPatch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(draft)) {
    if (COMMITTABLE_DRAFT_FIELDS.has(k)) mergedPatch[k] = v;
  }

  const nowIso = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {
    ...mergedPatch,
    original_snapshot: existing.original_snapshot ?? { ...existing, preparation_draft: undefined, original_snapshot: undefined },
    preparation_status: "ready",
    status: "ready_to_publish",
    preparation_version: existing.preparation_version + 1,
    preparation_notes: options.notes ?? existing.preparation_notes,
    prepared_at: existing.prepared_at ?? nowIso,
    prepared_by: existing.prepared_by ?? actorLabel,
    committed_at: nowIso,
    committed_by: actorLabel,
    updated_by: actorLabel
  };

  if (options.channels) {
    for (const ch of ["website", "facebook", "instagram", "email"] as const) {
      const requested = options.channels[ch];
      if (!requested) continue;
      if (requested === "published") {
        throw new ValidationError("Stage 2 cannot set a channel to 'published'. Publishing is a separate Stage 3 operation.");
      }
      const currentCol = `${ch}_status` as keyof Stage2Record;
      if (existing[currentCol] === "published") {
        continue; // Preserve existing live published status
      }
      if (requested === "ready" && !readiness.channel_eligibility[ch].eligible) {
        throw new ValidationError(
          `Channel '${ch}' is not eligible for ready status: ${readiness.channel_eligibility[ch].reasons.join(" ")}`
        );
      }
      updatePayload[`${ch}_status`] = requested;
    }
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from(tableName(type)).update(updatePayload).eq("id", id).select("*").single();
  if (error) throw new AppError("STAGE2_COMMIT_ERROR", error.message, 500);

  await writeStage2Audit(actorLabel, "stage2.committed", type, id, {
    version: (data as Stage2Record).preparation_version,
    channels: options.channels ?? {}
  });
  return { ...(data as Omit<Stage2Record, "content_type">), content_type: type };
}

export async function commitBatchEligible(
  type: Stage2ContentType,
  batchId: string,
  options: { channels?: Partial<Record<PublishingChannel, ChannelStatus>>; notes?: string },
  actorLabel: string
) {
  const { items } = await listApprovedForPreparation({ type, batch_id: batchId, page: 1, page_size: 100 });
  const committed: Stage2Record[] = [];
  const failed: Array<{ id: string; title: string; reasons: string[] }> = [];

  for (const item of items) {
    try {
      const res = await commitPreparedContent(type, item.id, options, actorLabel);
      committed.push(res);
    } catch (err) {
      const sb = getSupabaseAdmin();
      await sb
        .from(tableName(type))
        .update({ preparation_status: "needs_revision", updated_by: actorLabel })
        .eq("id", item.id);
      failed.push({
        id: item.id,
        title: getDisplayTitle(item),
        reasons: err instanceof ValidationError ? [err.message] : [err instanceof Error ? err.message : "Failed validation"]
      });
    }
  }

  return { batch_id: batchId, committed_count: committed.length, failed_count: failed.length, committed, failed };
}

export async function commitSelectedRecords(
  items: Array<{ type: Stage2ContentType; id: string }>,
  options: { channels?: Partial<Record<PublishingChannel, ChannelStatus>>; notes?: string },
  actorLabel: string
) {
  if (!items || items.length === 0) {
    throw new ValidationError("At least one record must be selected.");
  }

  const seen = new Set<string>();
  const uniqueItems = items.filter((item) => {
    const key = `${item.type}:${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const committed: Stage2Record[] = [];
  const failed: Array<{ id: string; content_type: Stage2ContentType; title: string; reasons: string[] }> = [];

  for (const item of uniqueItems) {
    try {
      const res = await commitPreparedContent(item.type, item.id, options, actorLabel);
      committed.push(res);
    } catch (err) {
      let title = item.id;
      try {
        const rec = await getStage2Record(item.type, item.id);
        title = getDisplayTitle(rec);
      } catch {
        // Record may not exist
      }
      failed.push({
        id: item.id,
        content_type: item.type,
        title,
        reasons: err instanceof ValidationError ? [err.message] : [err instanceof Error ? err.message : "Failed validation"]
      });
    }
  }

  return {
    requested_count: uniqueItems.length,
    committed_count: committed.length,
    failed_count: failed.length,
    committed,
    failed
  };
}

export async function reopenPreparation(
  type: Stage2ContentType,
  id: string,
  reason: string | undefined,
  actorLabel: string
) {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc("reopen_content_preparation", {
    p_content_type: type,
    p_record_id: id,
    p_reason: reason ?? null,
    p_actor: actorLabel
  });
  if (error) throw new AppError("STAGE2_REOPEN_ERROR", error.message, 500);

  await writeStage2Audit(actorLabel, "stage2.reopened", type, id, { reason: reason ?? null });
  return { ...(data as Omit<Stage2Record, "content_type">), content_type: type };
}

export async function setChannelReadiness(
  type: Stage2ContentType,
  id: string,
  channels: Partial<Record<PublishingChannel, ChannelStatus>>,
  actorLabel: string
) {
  const existing = await getStage2Record(type, id);
  const readiness = assessRecordReadiness(type, existing);

  for (const ch of ["website", "facebook", "instagram", "email"] as const) {
    const val = channels[ch];
    if (!val) continue;
    if (val === "published") {
      throw new ValidationError("Stage 2 cannot mark a channel as 'published'.");
    }
    if (val === "ready") {
      if (existing.preparation_status !== "ready") {
        throw new ConflictError("Record must be committed (preparation_status = 'ready') before marking channels ready.");
      }
      if (!readiness.channel_eligibility[ch].eligible) {
        throw new ValidationError(`Channel '${ch}' is not eligible: ${readiness.channel_eligibility[ch].reasons.join(" ")}`);
      }
    }
  }

  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc("set_channel_readiness", {
    p_content_type: type,
    p_record_id: id,
    p_website: existing.website_status === "published" ? null : channels.website ?? null,
    p_facebook: existing.facebook_status === "published" ? null : channels.facebook ?? null,
    p_instagram: existing.instagram_status === "published" ? null : channels.instagram ?? null,
    p_email: existing.email_status === "published" ? null : channels.email ?? null,
    p_actor: actorLabel
  });
  if (error) throw new AppError("STAGE2_CHANNEL_ERROR", error.message, 500);

  await writeStage2Audit(actorLabel, "stage2.channels_updated", type, id, { channels });
  return { ...(data as Omit<Stage2Record, "content_type">), content_type: type };
}

export async function uploadStage2Asset(params: {
  type: Stage2ContentType;
  id: string;
  buffer?: Buffer;
  fileName?: string;
  declaredMime?: string;
  externalUrl?: string;
  purpose?: AssetPurpose;
  actorLabel: string;
}) {
  await getStage2Record(params.type, params.id);
  let buf = params.buffer;
  let mime = params.declaredMime;
  let sourceUrl: string | null = null;

  if (!buf && params.externalUrl) {
    const fetched = await fetchSafeExternalImage(params.externalUrl);
    buf = fetched.buffer;
    mime = fetched.mimeType;
    sourceUrl = fetched.sourceUrl;
  }

  if (!buf) {
    throw new ValidationError("Provide either image file bytes or an external image_url.");
  }

  const stored = await uploadPermanentImage({
    type: params.type,
    recordId: params.id,
    buffer: buf,
    fileName: params.fileName ?? "asset",
    declaredMime: mime,
    purpose: params.purpose ?? "cover"
  });

  const sb = getSupabaseAdmin();
  await sb
    .from("canonical_assets")
    .update({ lifecycle_status: "replaced", replaced_at: new Date().toISOString() })
    .eq("content_type", params.type)
    .eq("record_id", params.id)
    .eq("lifecycle_status", "active");

  const { data: asset, error: assetErr } = await sb
    .from("canonical_assets")
    .insert({
      content_type: params.type,
      record_id: params.id,
      storage_provider: stored.storage_provider,
      public_id: stored.public_id,
      pathname: stored.pathname,
      permanent_url: stored.permanent_url,
      source_url: sourceUrl,
      mime_type: stored.mime_type,
      file_size: stored.file_size,
      width: stored.width,
      height: stored.height,
      purpose: params.purpose ?? "cover",
      uploaded_by: params.actorLabel,
      lifecycle_status: "active"
    })
    .select("*")
    .single();
  if (assetErr) throw new AppError("ASSET_REGISTRY_ERROR", assetErr.message, 500);

  const { data: updated, error: dbErr } = await sb
    .from(tableName(params.type))
    .update({
      image_path: stored.pathname,
      permanent_image_url: stored.permanent_url,
      image_public_id: stored.public_id,
      image_storage_provider: stored.storage_provider,
      updated_by: params.actorLabel
    })
    .eq("id", params.id)
    .select("*")
    .single();
  if (dbErr) throw new AppError("DB_UPDATE_ERROR", dbErr.message, 500);

  await writeStage2Audit(params.actorLabel, "stage2.asset_uploaded", params.type, params.id, {
    asset_id: asset.id,
    storage_provider: stored.storage_provider,
    public_id: stored.public_id
  });

  return { record: { ...(updated as Omit<Stage2Record, "content_type">), content_type: params.type }, asset };
}

export async function previewAssetCleanup(filter: {
  type?: Stage2ContentType;
  year?: number;
  older_than_days?: number;
}) {
  const sb = getSupabaseAdmin();
  let query = sb
    .from("canonical_assets")
    .select("*")
    .in("lifecycle_status", ["replaced", "orphaned"])
    .order("created_at", { ascending: true });

  if (filter.type) query = query.eq("content_type", filter.type);
  const { data: candidates, error } = await query;
  if (error) throw new AppError("DB_READ_ERROR", error.message, 500);

  const cutoffMs = filter.older_than_days
    ? Date.now() - filter.older_than_days * 24 * 60 * 60 * 1000
    : null;

  const referencedUrls = new Set<string>();
  const referencedPublicIds = new Set<string>();
  for (const tbl of ["events", "businesses", "offers"] as const) {
    const { data: refs } = await sb
      .from(tbl)
      .select("permanent_image_url, image_url, image_public_id, is_published, status");
    for (const r of refs ?? []) {
      if (r.permanent_image_url) referencedUrls.add(r.permanent_image_url);
      if (r.image_url) referencedUrls.add(r.image_url);
      if (r.image_public_id) referencedPublicIds.add(r.image_public_id);
    }
  }

  const safeCandidates = [];
  const protectedAssets = [];
  let recoverableBytes = 0;

  for (const asset of candidates ?? []) {
    if (filter.year && new Date(asset.created_at).getUTCFullYear() !== filter.year) continue;
    if (cutoffMs && new Date(asset.created_at).getTime() > cutoffMs) continue;

    if (referencedUrls.has(asset.permanent_url) || referencedPublicIds.has(asset.public_id)) {
      protectedAssets.push({ ...asset, reason: "Still referenced by an active, prepared, or published record." });
    } else {
      safeCandidates.push(asset);
      recoverableBytes += Number(asset.file_size ?? 0);
    }
  }

  return {
    candidate_count: safeCandidates.length,
    recoverable_bytes: recoverableBytes,
    protected_count: protectedAssets.length,
    candidates: safeCandidates,
    protected: protectedAssets
  };
}

export async function deleteUnusedAsset(assetId: string, confirm: boolean, actorLabel: string) {
  if (!confirm) {
    throw new ValidationError("Explicit confirmation (confirm=true) is required to permanently delete an asset.");
  }
  const sb = getSupabaseAdmin();
  const { data: asset, error } = await sb.from("canonical_assets").select("*").eq("id", assetId).maybeSingle();
  if (error) throw new AppError("DB_READ_ERROR", error.message, 500);
  if (!asset) throw new NotFoundError(`Asset ${assetId} not found.`);

  const preview = await previewAssetCleanup({});
  const isProtected = preview.protected.some((p) => p.id === assetId);
  if (isProtected || asset.lifecycle_status === "active") {
    throw new ConflictError(
      "Asset is still referenced by an active, prepared, or published record and cannot be deleted.",
      "ASSET_IN_USE"
    );
  }

  await destroyStoredImage(asset.storage_provider as StorageProvider, asset.public_id);
  await sb
    .from("canonical_assets")
    .update({ lifecycle_status: "deleted", deleted_at: new Date().toISOString() })
    .eq("id", assetId);

  await writeStage2Audit(actorLabel, "stage2.asset_deleted", "canonical_asset", assetId, {
    public_id: asset.public_id
  });
  return { deleted: true, id: assetId };
}
