import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { slugify, validateExternalHttpUrl } from "@/lib/security/url";
import { writeAuditLog } from "@/modules/audit/audit.service";
import { uploadPermanentImage } from "@/modules/media/cloudinary.service";
import { resolveEffectiveMediaUrl } from "@/modules/media/media-status";
import {
  CanonicalContentType,
  isValidTransition,
  resolveWorkflowStatus,
  UnifiedWorkflowStatus,
  WORKFLOW_STATES,
  WorkflowStatus
} from "./workflow";

export interface CanonicalEventRow {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  category: string;
  event_type: string;
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  starts_at: string;
  ends_at: string | null;
  timezone: string;
  venue: string | null;
  address: string | null;
  suburb: string | null;
  organizer: string | null;
  contact_information: string | null;
  ticket_url: string | null;
  is_free: boolean;
  ticket_price: number | null;
  booking_info: string | null;
  tags: string[];
  source_url: string | null;
  image_url: string | null;
  image_path: string | null;
  permanent_image_url?: string | null;
  stored_image_url?: string | null;
  preparation_status?: string;
  preparation_version?: number;
  preparation_draft?: Record<string, unknown> | null;
  status: WorkflowStatus;
  review_notes: string | null;
  approved_at: string | null;
  approved_by: string | null;
  is_published: boolean;
  published_url: string | null;
  published_at: string | null;
  external_record_id: string | null;
  last_publish_error: string | null;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CanonicalBusinessRow {
  id: string;
  business_name: string;
  slug: string;
  description: string | null;
  business_category: string;
  subcategory: string | null;
  address: string | null;
  suburb: string | null;
  phone: string | null;
  email: string | null;
  website_url: string | null;
  operating_hours: string | null;
  contact_name: string | null;
  facebook_url: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
  tags: string[];
  source_url: string | null;
  image_url: string | null;
  image_path: string | null;
  permanent_image_url?: string | null;
  stored_image_url?: string | null;
  preparation_status?: string;
  preparation_version?: number;
  preparation_draft?: Record<string, unknown> | null;
  status: WorkflowStatus;
  review_notes: string | null;
  approved_at: string | null;
  approved_by: string | null;
  is_published: boolean;
  published_url: string | null;
  published_at: string | null;
  external_record_id: string | null;
  last_publish_error: string | null;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CanonicalOfferRow {
  id: string;
  title: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  category: string;
  business_id: string | null;
  business_name: string | null;
  discount_info: string | null;
  offer_terms: string | null;
  starts_at: string | null;
  expires_at: string | null;
  redemption_instructions: string | null;
  suburb: string | null;
  tags: string[];
  source_url: string | null;
  image_url: string | null;
  image_path: string | null;
  permanent_image_url?: string | null;
  stored_image_url?: string | null;
  preparation_status?: string;
  preparation_version?: number;
  preparation_draft?: Record<string, unknown> | null;
  status: WorkflowStatus;
  review_notes: string | null;
  approved_at: string | null;
  approved_by: string | null;
  is_published: boolean;
  published_url: string | null;
  published_at: string | null;
  external_record_id: string | null;
  last_publish_error: string | null;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export type CanonicalRow = CanonicalEventRow | CanonicalBusinessRow | CanonicalOfferRow;

function tableName(type: CanonicalContentType): "events" | "businesses" | "offers" {
  if (type === "event") return "events";
  if (type === "business") return "businesses";
  return "offers";
}

function getTitle(row: CanonicalRow, type: CanonicalContentType): string {
  return type === "business"
    ? (row as CanonicalBusinessRow).business_name
    : (row as CanonicalEventRow | CanonicalOfferRow).title;
}

const STORAGE_BUCKET = "ops-media";

async function attachSignedUrls<
  T extends {
    image_url?: string | null;
    image_path: string | null;
    permanent_image_url?: string | null;
    stored_image_url?: string | null;
    workflow_status?: string | null;
    status?: string | null;
    preparation_status?: string | null;
    website_status?: string | null;
    is_published?: boolean | null;
    last_publish_error?: string | null;
    preparation_draft?: Record<string, unknown> | null;
  }
>(rows: T[]): Promise<T[]> {
  const needSigned = rows.filter((r) => !r.permanent_image_url && Boolean(r.image_path));
  const urlMap = new Map<string, string>();
  if (needSigned.length > 0) {
    const sb = getSupabaseAdmin();
    const paths = [...new Set(needSigned.map((r) => r.image_path!))];
    const { data } = await sb.storage.from(STORAGE_BUCKET).createSignedUrls(paths, 3600);
    for (const entry of data ?? []) {
      if (entry.path && entry.signedUrl) {
        urlMap.set(entry.path, entry.signedUrl);
      }
    }
  }

  return rows.map((r) => {
    const wf = resolveWorkflowStatus({
      workflow_status: r.workflow_status,
      status: r.status,
      preparation_status: r.preparation_status,
      website_status: r.website_status,
      is_published: r.is_published,
      last_publish_error: r.last_publish_error,
      preparation_draft: r.preparation_draft
    });
    return {
      ...r,
      workflow_status: wf.workflow_status,
      workflow_source: wf.source,
      workflow_ambiguous: wf.is_ambiguous,
      responsible_agent: WORKFLOW_STATES[wf.workflow_status].responsibleLabel,
      stored_image_url: resolveEffectiveMediaUrl({
        image_url: r.image_url,
        permanent_image_url: r.permanent_image_url,
        signed_image_url: r.image_path ? urlMap.get(r.image_path) ?? null : null
      })
    };
  });
}

export interface ListCanonicalFilter {
  status?: WorkflowStatus;
  workflow_status?: UnifiedWorkflowStatus;
  is_published?: boolean;
  category?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export async function listCanonicalRecords(type: CanonicalContentType, filter: ListCanonicalFilter = {}) {
  const sb = getSupabaseAdmin();
  const table = tableName(type);
  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, filter.pageSize ?? 50));

  let query = sb.from(table).select("*", { count: "exact" });

  if (filter.status) {
    query = query.eq("status", filter.status);
  }

  if (filter.is_published !== undefined) {
    query = query.eq("is_published", filter.is_published);
  }

  if (filter.category) {
    query = query.eq(type === "business" ? "business_category" : "category", filter.category);
  }

  if (filter.search && filter.search.trim()) {
    const q = filter.search.trim();
    if (type === "event") {
      query = query.or(`title.ilike.%${q}%,venue.ilike.%${q}%,suburb.ilike.%${q}%`);
    } else if (type === "business") {
      query = query.or(`business_name.ilike.%${q}%,suburb.ilike.%${q}%,address.ilike.%${q}%`);
    } else {
      query = query.or(`title.ilike.%${q}%,business_name.ilike.%${q}%,suburb.ilike.%${q}%`);
    }
  }

  query = query.order("updated_at", { ascending: false });

  if (filter.workflow_status) {
    // Filter safely in-memory via compatibility resolver so it works both before
    // and after Gemini adds the `workflow_status` column to live Supabase.
    const { data, error } = await query.limit(1000);
    if (error) throw new AppError("DB_QUERY_ERROR", error.message, 500);
    const enrichedAll = await attachSignedUrls((data ?? []) as CanonicalRow[]);
    const matched = enrichedAll.filter(
      (r) => (r as unknown as Record<string, unknown>).workflow_status === filter.workflow_status
    );
    const start = (page - 1) * pageSize;
    return {
      items: matched.slice(start, start + pageSize),
      total: matched.length,
      page,
      pageSize
    };
  }

  query = query.range((page - 1) * pageSize, page * pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new AppError("DB_QUERY_ERROR", error.message, 500);

  const items = await attachSignedUrls((data ?? []) as CanonicalRow[]);
  return {
    items,
    total: count ?? items.length,
    page,
    pageSize
  };
}

export async function getCanonicalRecord(type: CanonicalContentType, id: string): Promise<CanonicalRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from(tableName(type)).select("*").eq("id", id).maybeSingle();
  if (error) throw new AppError("DB_QUERY_ERROR", error.message, 500);
  if (!data) throw new NotFoundError(`${type} ${id} not found.`);
  const [enriched] = await attachSignedUrls([data as CanonicalRow]);
  return enriched!;
}

export async function createCanonicalRecord(
  type: CanonicalContentType,
  input: Record<string, unknown>,
  actorLabel: string
): Promise<CanonicalRow> {
  const sb = getSupabaseAdmin();
  const id = randomUUID();

  if (input.source_url) validateExternalHttpUrl(String(input.source_url), "source_url");
  if (input.image_url) validateExternalHttpUrl(String(input.image_url), "image_url");
  if (input.permanent_image_url) validateExternalHttpUrl(String(input.permanent_image_url), "permanent_image_url");

  if (type === "event") {
    const title = String(input.title ?? "").trim();
    if (!title) throw new ValidationError("Event title is required.");
    const startsAt = String(input.starts_at ?? new Date(Date.now() + 7 * 86_400_000).toISOString());
    const endsAt = input.ends_at ? String(input.ends_at) : null;
    if (endsAt && new Date(endsAt).getTime() < new Date(startsAt).getTime()) {
      throw new ValidationError("End date/time must not be earlier than start date/time.");
    }

    const row = {
      id,
      title,
      slug: `${slugify(title)}-${id.slice(0, 6)}`,
      description: input.description ? String(input.description) : null,
      category: String(input.category || "community"),
      event_type: String(input.event_type || "community-event"),
      event_date: startsAt.slice(0, 10),
      start_time: input.start_time ? String(input.start_time) : startsAt.slice(11, 16),
      end_time: input.end_time ? String(input.end_time) : endsAt ? endsAt.slice(11, 16) : null,
      starts_at: startsAt,
      ends_at: endsAt,
      timezone: String(input.timezone || "Australia/Sydney"),
      venue: input.venue ? String(input.venue) : null,
      address: input.address ? String(input.address) : null,
      suburb: input.suburb ? String(input.suburb) : null,
      organizer: input.organizer ? String(input.organizer) : null,
      contact_information: input.contact_information ? String(input.contact_information) : null,
      ticket_url: input.ticket_url ? validateExternalHttpUrl(String(input.ticket_url), "ticket_url") : null,
      is_free: input.is_free !== undefined ? Boolean(input.is_free) : true,
      ticket_price: input.ticket_price != null && input.ticket_price !== "" ? Number(input.ticket_price) : null,
      booking_info: input.booking_info ? String(input.booking_info) : null,
      tags: Array.isArray(input.tags) ? input.tags.map(String) : [],
      source_url: input.source_url ? String(input.source_url) : null,
      image_url: input.image_url ? String(input.image_url) : null,
      ...(input.permanent_image_url
        ? {
            permanent_image_url: String(input.permanent_image_url),
            image_storage_provider: String(input.permanent_image_url).includes("res.cloudinary.com")
              ? "cloudinary"
              : null
          }
        : {}),
      status: "pending",
      created_by: actorLabel,
      updated_by: actorLabel
    };

    const { data, error } = await sb.from("events").insert(row).select("*").single();
    if (error) throw new AppError("DB_INSERT_ERROR", error.message, 500);
    return data as CanonicalEventRow;
  }

  if (type === "offer") {
    const title = String(input.title ?? "").trim();
    if (!title) throw new ValidationError("Offer title is required.");
    const row = {
      id,
      title,
      slug: `${slugify(title)}-${id.slice(0, 6)}`,
      short_description: input.short_description ? String(input.short_description) : null,
      description: input.description ? String(input.description) : null,
      category: String(input.category || "general"),
      business_id: input.business_id ? String(input.business_id) : null,
      business_name: input.business_name ? String(input.business_name) : null,
      discount_info: input.discount_info ? String(input.discount_info) : null,
      offer_terms: input.offer_terms ? String(input.offer_terms) : null,
      starts_at: input.starts_at ? String(input.starts_at) : null,
      expires_at: input.expires_at ? String(input.expires_at) : null,
      redemption_instructions: input.redemption_instructions ? String(input.redemption_instructions) : null,
      suburb: input.suburb ? String(input.suburb) : null,
      tags: Array.isArray(input.tags) ? input.tags.map(String) : [],
      source_url: input.source_url ? String(input.source_url) : null,
      image_url: input.image_url ? String(input.image_url) : null,
      ...(input.permanent_image_url
        ? {
            permanent_image_url: String(input.permanent_image_url),
            image_storage_provider: String(input.permanent_image_url).includes("res.cloudinary.com")
              ? "cloudinary"
              : null
          }
        : {}),
      status: "pending",
      created_by: actorLabel,
      updated_by: actorLabel
    };
    const { data, error } = await sb.from("offers").insert(row).select("*").single();
    if (error) throw new AppError("DB_INSERT_ERROR", error.message, 500);
    return data as CanonicalOfferRow;
  }

  const businessName = String(input.business_name ?? "").trim();
  if (!businessName) throw new ValidationError("Business name is required.");

  const row = {
    id,
    business_name: businessName,
    slug: `${slugify(businessName)}-${id.slice(0, 6)}`,
    description: input.description ? String(input.description) : null,
    business_category: String(input.business_category || "eats"),
    subcategory: input.subcategory ? String(input.subcategory) : null,
    address: input.address ? String(input.address) : null,
    suburb: input.suburb ? String(input.suburb) : null,
    phone: input.phone ? String(input.phone) : null,
    email: input.email ? String(input.email) : null,
    website_url: input.website_url ? validateExternalHttpUrl(String(input.website_url), "website_url") : null,
    operating_hours: input.operating_hours ? String(input.operating_hours) : null,
    contact_name: input.contact_name ? String(input.contact_name) : null,
    facebook_url: input.facebook_url ? validateExternalHttpUrl(String(input.facebook_url), "facebook_url") : null,
    instagram_url: input.instagram_url ? validateExternalHttpUrl(String(input.instagram_url), "instagram_url") : null,
    linkedin_url: input.linkedin_url ? validateExternalHttpUrl(String(input.linkedin_url), "linkedin_url") : null,
    tags: Array.isArray(input.tags) ? input.tags.map(String) : [],
    source_url: input.source_url ? String(input.source_url) : null,
    image_url: input.image_url ? String(input.image_url) : null,
    status: "pending_screening",
    created_by: actorLabel,
    updated_by: actorLabel
  };

  const { data, error } = await sb.from("businesses").insert(row).select("*").single();
  if (error) throw new AppError("DB_INSERT_ERROR", error.message, 500);
  return data as CanonicalBusinessRow;
}

const MATERIAL_QA_FIELDS = new Set([
  "title", "business_name", "description", "category", "business_category",
  "starts_at", "ends_at", "venue", "address", "suburb", "ticket_url",
  "is_free", "ticket_price", "source_url", "image_url", "permanent_image_url", "image_path",
  "phone", "email", "website_url", "operating_hours"
]);

function actorTypeFromLabel(label: string): "human" | "agent" {
  return label.startsWith("MUSE-") || label.startsWith("W0") || label.includes("agent") ? "agent" : "human";
}

export async function updateCanonicalRecord(
  type: CanonicalContentType,
  id: string,
  patch: Record<string, unknown>,
  actorLabel: string
): Promise<CanonicalRow> {
  const existing = await getCanonicalRecord(type, id);
  const sb = getSupabaseAdmin();

  const allowedEventFields = new Set([
    "title", "description", "category", "event_type", "event_date", "start_time", "end_time",
    "starts_at", "ends_at", "timezone", "venue", "address", "suburb", "organizer",
    "contact_information", "ticket_url", "is_free", "ticket_price", "booking_info",
    "tags", "source_url", "image_url", "permanent_image_url", "image_path", "image_public_id",
    "image_storage_provider", "review_notes"
  ]);
  const allowedBizFields = new Set([
    "business_name", "description", "business_category", "subcategory", "address", "suburb",
    "phone", "email", "website_url", "operating_hours", "contact_name",
    "facebook_url", "instagram_url", "linkedin_url", "tags", "source_url", "image_url",
    "permanent_image_url", "image_path", "image_public_id", "image_storage_provider", "review_notes"
  ]);

  const allowedOfferFields = new Set([
    "title", "short_description", "description", "category", "business_id", "business_name",
    "discount_info", "offer_terms", "starts_at", "expires_at", "redemption_instructions",
    "suburb", "tags", "source_url", "image_url", "permanent_image_url", "image_path",
    "image_public_id", "image_storage_provider", "review_notes"
  ]);

  const allowed =
    type === "event" ? allowedEventFields : type === "business" ? allowedBizFields : allowedOfferFields;
  const updateData: Record<string, unknown> = { updated_by: actorLabel };
  let materialChanged = false;

  for (const [key, val] of Object.entries(patch)) {
    if (!allowed.has(key)) continue;
    const nextVal =
      (key === "source_url" ||
        key === "image_url" ||
        key === "permanent_image_url" ||
        key === "website_url" ||
        key === "ticket_url") &&
      val
        ? validateExternalHttpUrl(String(val), key)
        : val;
    updateData[key] = nextVal;
    const prevVal = (existing as unknown as Record<string, unknown>)[key] ?? null;
    if (MATERIAL_QA_FIELDS.has(key) && JSON.stringify(prevVal) !== JSON.stringify(nextVal ?? null)) {
      materialChanged = true;
    }
  }

  if (patch.status && patch.status !== existing.status) {
    const target = patch.status as WorkflowStatus;
    if (!isValidTransition(existing.status, target)) {
      throw new ConflictError(
        `Invalid workflow transition from "${existing.status}" to "${target}".`,
        "INVALID_STATE_TRANSITION"
      );
    }
    updateData.status = target;
    if (target === "approved") {
      updateData.approved_at = new Date().toISOString();
      updateData.approved_by = actorLabel;
    }
  }

  const { data, error } = await sb
    .from(tableName(type))
    .update(updateData)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new AppError("DB_UPDATE_ERROR", error.message, 500);

  const actorType = actorTypeFromLabel(actorLabel);
  await writeAuditLog({
    actorType,
    actorId: null,
    actorLabel,
    action: updateData.status ? "canonical.transitioned" : "canonical.updated",
    resourceType: type,
    resourceId: id,
    beforeData: { status: existing.status },
    afterData: { status: (data as CanonicalRow).status },
    metadata: {
      entity_type: type,
      record_id: id,
      fields: Object.keys(updateData).filter((k) => k !== "updated_by"),
      review_notes: (updateData.review_notes as string | undefined) ?? null,
      outcome: "success"
    }
  });

  const [enriched] = await attachSignedUrls([data as CanonicalRow]);
  return enriched!;
}

export async function bulkTransitionRecords(
  type: CanonicalContentType,
  ids: string[],
  targetStatus: WorkflowStatus,
  reviewNotes: string | undefined,
  actorLabel: string
) {
  if (!ids || ids.length === 0) {
    throw new ValidationError("At least one record ID is required.");
  }

  const uniqueIds = [...new Set(ids)];
  const sb = getSupabaseAdmin();
  const table = tableName(type);
  const { data: rows, error } = await sb.from(table).select("*").in("id", uniqueIds);
  if (error) throw new AppError("DB_QUERY_ERROR", error.message, 500);

  const foundRows = (rows ?? []) as CanonicalRow[];
  const foundMap = new Map(foundRows.map((r) => [r.id, r]));
  const eligibleRows: CanonicalRow[] = [];
  const skipped: Array<{ id: string; title: string; current_status: string; reason: string }> = [];
  const failed: Array<{ id: string; title: string; reason: string }> = [];

  for (const reqId of uniqueIds) {
    const row = foundMap.get(reqId);
    if (!row) {
      failed.push({ id: reqId, title: reqId, reason: "Record not found in database." });
      continue;
    }
    if (!isValidTransition(row.status, targetStatus)) {
      skipped.push({
        id: row.id,
        title: getTitle(row, type),
        current_status: row.status,
        reason: `Cannot transition from "${row.status}" to "${targetStatus}".`
      });
    } else {
      eligibleRows.push(row);
    }
  }

  let updated: CanonicalRow[] = [];
  if (eligibleRows.length > 0) {
    const eligibleIds = eligibleRows.map((r) => r.id);
    const patch: Record<string, unknown> = {
      status: targetStatus,
      updated_by: actorLabel
    };
    if (reviewNotes !== undefined && reviewNotes.trim()) {
      patch.review_notes = reviewNotes.trim();
    }
    if (targetStatus === "approved") {
      patch.approved_at = new Date().toISOString();
      patch.approved_by = actorLabel;
    }

    const { data: updData, error: updErr } = await sb
      .from(table)
      .update(patch)
      .in("id", eligibleIds)
      .select("*");
    if (updErr) throw new AppError("DB_UPDATE_ERROR", updErr.message, 500);
    updated = (updData ?? []) as CanonicalRow[];

    const actorType = actorTypeFromLabel(actorLabel);
    const updatedMap = new Map(updated.map((u) => [u.id, u]));
    for (const prev of eligibleRows) {
      const next = updatedMap.get(prev.id);
      if (!next) {
        failed.push({ id: prev.id, title: getTitle(prev, type), reason: "Update affected zero rows." });
        continue;
      }
      await writeAuditLog({
        actorType,
        actorId: null,
        actorLabel,
        action: "canonical.bulk_transition",
        resourceType: type,
        resourceId: prev.id,
        beforeData: { status: prev.status },
        afterData: { status: next.status },
        metadata: {
          entity_type: type,
          record_id: prev.id,
          review_notes: reviewNotes?.trim() || null,
          outcome: "success"
        }
      });
    }
  }

  return {
    target_status: targetStatus,
    requested_count: uniqueIds.length,
    updated_count: updated.length,
    skipped_count: skipped.length,
    failed_count: failed.length,
    updated_ids: updated.map((r) => r.id),
    skipped,
    failed
  };
}

export async function uploadCanonicalImage(
  type: CanonicalContentType,
  id: string,
  fileBuffer: Buffer,
  fileName: string,
  mimeType: string,
  actorLabel: string,
  sourceUrl?: string | null
) {
  await getCanonicalRecord(type, id);
  const stored = await uploadPermanentImage({
    type,
    recordId: id,
    buffer: fileBuffer,
    fileName,
    declaredMime: mimeType,
    purpose: "cover"
  });

  const sb = getSupabaseAdmin();
  const { data: updated, error: dbErr } = await sb
    .from(tableName(type))
    .update({
      image_path: stored.pathname,
      permanent_image_url: stored.permanent_url,
      image_public_id: stored.public_id,
      image_storage_provider: stored.storage_provider,
      updated_by: actorLabel
    })
    .eq("id", id)
    .select("*")
    .single();
  if (dbErr) throw new AppError("DB_UPDATE_ERROR", dbErr.message, 500);

  const [enriched] = await attachSignedUrls([updated as CanonicalRow]);
  return enriched!;
}

export async function removeCanonicalImage(type: CanonicalContentType, id: string, actorLabel: string) {
  await getCanonicalRecord(type, id);
  const sb = getSupabaseAdmin();

  const { data, error } = await sb
    .from(tableName(type))
    .update({
      image_path: null,
      permanent_image_url: null,
      image_public_id: null,
      image_storage_provider: null,
      updated_by: actorLabel
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new AppError("DB_UPDATE_ERROR", error.message, 500);
  return data as CanonicalRow;
}

const NV_BIZ_CAT_MAP: Record<string, string> = {
  hospitality: "eats",
  "home-trades": "tradies",
  "health-beauty": "wellness",
  "fitness-recreation": "wellness"
};

/**
 * Reconciles a potentially ambiguous/failed publishing attempt against the live
 * Neighbourhood Voice website by slug BEFORE retrying, preventing duplicates.
 */
export async function reconcileExistingNvPublication(
  type: CanonicalContentType,
  id: string,
  actorLabel: string
): Promise<CanonicalRow | null> {
  const nvUrl = process.env.NV_SUPABASE_URL;
  const nvKey = process.env.NV_SUPABASE_SERVICE_ROLE_KEY;
  if (!nvUrl || !nvKey) return null;

  const record = await getCanonicalRecord(type, id);
  const nv = createClient(nvUrl, nvKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const nvTable = type === "event" ? "events" : type === "business" ? "businesses" : "deals";
  const { data: existing } = await nv
    .from(nvTable)
    .select("id, slug, status, published_at")
    .eq("slug", record.slug)
    .maybeSingle();

  if (!existing || existing.status !== "published") return null;

  const publishedUrl =
    type === "event"
      ? `https://www.neighbourhoodvoice.com.au/events/${existing.slug}`
      : type === "business"
        ? `https://www.neighbourhoodvoice.com.au/services/directory/${existing.slug}`
        : `https://www.neighbourhoodvoice.com.au/deals/${existing.slug}`;

  const sb = getSupabaseAdmin();
  const { data: updated, error } = await sb
    .from(tableName(type))
    .update({
      status: "approved",
      is_published: true,
      published_url: publishedUrl,
      published_at: existing.published_at ?? new Date().toISOString(),
      external_record_id: existing.id,
      last_publish_error: null,
      updated_by: actorLabel
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new AppError("DB_UPDATE_ERROR", error.message, 500);
  return (await attachSignedUrls([updated as CanonicalRow]))[0]!;
}

export async function publishCanonicalRecordToNV(
  type: CanonicalContentType,
  id: string,
  actorLabel: string
): Promise<CanonicalRow> {
  const record = await getCanonicalRecord(type, id);
  if (record.status !== "approved") {
    throw new ConflictError(
      `Record must be in "approved" status before publishing (currently "${record.status}").`,
      "NOT_READY_TO_PUBLISH"
    );
  }

  const nvUrl = process.env.NV_SUPABASE_URL;
  const nvKey = process.env.NV_SUPABASE_SERVICE_ROLE_KEY;
  if (!nvUrl || !nvKey) {
    throw new AppError("NV_NOT_CONFIGURED", "NV_SUPABASE_URL and NV_SUPABASE_SERVICE_ROLE_KEY are not configured.", 500);
  }

  const nv = createClient(nvUrl, nvKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const sb = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const effectiveImageUrl = resolveEffectiveMediaUrl({
    image_url: record.image_url,
    permanent_image_url: record.permanent_image_url,
    signed_image_url: record.stored_image_url
  });

  try {
    if (type === "event") {
      const evt = record as CanonicalEventRow;
      let suburbId: string | null = null;
      if (evt.suburb) {
        const { data: sub } = await nv.from("suburbs").select("id").ilike("name", evt.suburb).maybeSingle();
        suburbId = sub?.id ?? null;
      }
      const { data: cat } = await nv.from("event_categories").select("id").eq("slug", evt.category).maybeSingle();

      const { data: saved, error } = await nv
        .from("events")
        .upsert(
          {
            slug: evt.slug,
            name: evt.title,
            description: evt.description,
            suburb: evt.suburb,
            suburb_id: suburbId,
            event_category_id: cat?.id ?? null,
            venue_name: evt.venue,
            venue_address: evt.address,
            start_at: evt.starts_at,
            end_at: evt.ends_at,
            organiser_name: evt.organizer,
            entered_by: actorLabel,
            source: evt.source_url,
            tags: evt.tags ?? [],
            website_url: evt.ticket_url ?? evt.source_url,
            ticket_price_info: evt.is_free ? "Free" : evt.ticket_price != null ? `AUD ${evt.ticket_price}` : null,
            how_to_book: evt.booking_info ?? evt.ticket_url,
            image_url: effectiveImageUrl,
            members_only: false,
            status: "published",
            published_at: nowIso
          },
          { onConflict: "slug" }
        )
        .select("id, slug, published_at")
        .single();
      if (error) throw new Error(error.message);

      const publishedUrl = `https://www.neighbourhoodvoice.com.au/events/${saved.slug}`;
      const { data: updated } = await sb
        .from("events")
        .update({
          status: "approved",
          is_published: true,
          published_url: publishedUrl,
          published_at: saved.published_at ?? nowIso,
          external_record_id: saved.id,
          last_publish_error: null,
          updated_by: actorLabel
        })
        .eq("id", id)
        .select("*")
        .single();
      await writeAuditLog({
        actorType: actorTypeFromLabel(actorLabel),
        actorId: null,
        actorLabel,
        action: "canonical.published",
        resourceType: "event",
        resourceId: id,
        beforeData: { status: record.status, is_published: record.is_published },
        afterData: { status: "approved", is_published: true, published_url: publishedUrl },
        metadata: { entity_type: "event", record_id: id, outcome: "success" }
      });
      return (await attachSignedUrls([updated as CanonicalRow]))[0]!;
    }

    if (type === "offer") {
      const offer = record as CanonicalOfferRow;
      let extBizId: string | null = null;

      if (offer.business_id) {
        const { data: linkedBiz } = await sb
          .from("businesses")
          .select("id, external_record_id")
          .eq("id", offer.business_id)
          .maybeSingle();
        extBizId = linkedBiz?.external_record_id ?? null;
      }

      const bizName = (offer.business_name ?? "").trim();
      if (!extBizId && bizName) {
        const { data: existingNvBiz } = await nv
          .from("businesses")
          .select("id")
          .ilike("business_name", bizName)
          .limit(1)
          .maybeSingle();
        extBizId = existingNvBiz?.id ?? null;
      }

      if (!extBizId) {
        // Look up a matching platform business or auto-create a published business in NV so deals.business_id is satisfied
        let platBiz: CanonicalBusinessRow | null = null;
        if (offer.business_id) {
          const { data } = await sb.from("businesses").select("*").eq("id", offer.business_id).maybeSingle();
          platBiz = (data as CanonicalBusinessRow | null) ?? null;
        } else if (bizName) {
          const { data } = await sb.from("businesses").select("*").ilike("business_name", bizName).limit(1).maybeSingle();
          platBiz = (data as CanonicalBusinessRow | null) ?? null;
        }

        const targetBizName = platBiz?.business_name ?? (bizName || offer.title);
        const catSlug = NV_BIZ_CAT_MAP[platBiz?.business_category ?? offer.category] ?? platBiz?.business_category ?? "eats";
        let { data: bizCat } = await nv.from("business_categories").select("id").eq("slug", catSlug).maybeSingle();
        if (!bizCat) {
          const { data: fallbackCat } = await nv.from("business_categories").select("id").limit(1).maybeSingle();
          bizCat = fallbackCat;
        }
        if (!bizCat) throw new Error("No business_categories found in Neighbourhood Voice database.");

        let suburbId: string | null = null;
        const targetSuburb = platBiz?.suburb ?? offer.suburb;
        if (targetSuburb) {
          const { data: sub } = await nv.from("suburbs").select("id").ilike("name", targetSuburb).maybeSingle();
          suburbId = sub?.id ?? null;
        }

        const bizSlug = platBiz?.slug ?? `${slugify(targetBizName)}-${offer.id.slice(0, 6)}`;
        const { data: savedBiz, error: bizErr } = await nv
          .from("businesses")
          .upsert(
            {
              slug: bizSlug,
              business_name: targetBizName,
              business_category_id: bizCat.id,
              suburb_id: suburbId,
              contact_name: platBiz?.contact_name ?? null,
              mobile: platBiz?.phone ?? null,
              email: platBiz?.email ?? null,
              website_url: platBiz?.website_url ?? offer.source_url ?? null,
              address_line_1: platBiz?.address ?? null,
              description: platBiz?.description ?? null,
              cover_image_url: resolveEffectiveMediaUrl({
                image_url: platBiz?.image_url,
                permanent_image_url: platBiz?.permanent_image_url
              }),
              tags: platBiz?.tags ?? [],
              members_only: false,
              status: "published"
            },
            { onConflict: "slug" }
          )
          .select("id, slug")
          .single();
        if (bizErr) throw new Error(`Failed to provision NV business for offer: ${bizErr.message}`);
        extBizId = savedBiz.id;

        if (platBiz) {
          await sb
            .from("businesses")
            .update({
              external_record_id: savedBiz.id,
              published_url: `https://www.neighbourhoodvoice.com.au/services/directory/${savedBiz.slug}`,
              is_published: true,
              published_at: platBiz.published_at ?? nowIso,
              updated_by: actorLabel
            })
            .eq("id", platBiz.id);
        }
      }

      let { data: dealType } = await nv
        .from("deal_types")
        .select("id")
        .eq("slug", offer.category)
        .maybeSingle();
      if (!dealType) {
        const { data: fallbackDealType } = await nv
          .from("deal_types")
          .select("id")
          .eq("slug", "offer")
          .maybeSingle();
        dealType = fallbackDealType;
      }

      const { data: saved, error } = await nv
        .from("deals")
        .upsert(
          {
            business_id: extBizId,
            deal_type_id: dealType?.id ?? null,
            title: offer.title,
            slug: offer.slug,
            short_description: offer.short_description,
            description: offer.description,
            offer_text: offer.discount_info ?? offer.short_description ?? offer.title,
            start_at: offer.starts_at,
            expires_at: offer.expires_at,
            website_url: offer.source_url,
            image_url: effectiveImageUrl,
            members_only: false,
            status: "published",
            published_at: nowIso
          },
          { onConflict: "slug" }
        )
        .select("id, slug, published_at")
        .single();
      if (error) throw new Error(error.message);

      const publishedUrl = `https://www.neighbourhoodvoice.com.au/deals/${saved.slug}`;
      const { data: updated } = await sb
        .from("offers")
        .update({
          status: "approved",
          is_published: true,
          published_url: publishedUrl,
          published_at: saved.published_at ?? nowIso,
          external_record_id: saved.id,
          last_publish_error: null,
          updated_by: actorLabel
        })
        .eq("id", id)
        .select("*")
        .single();
      await writeAuditLog({
        actorType: actorTypeFromLabel(actorLabel),
        actorId: null,
        actorLabel,
        action: "canonical.published",
        resourceType: "offer",
        resourceId: id,
        beforeData: { status: record.status, is_published: record.is_published },
        afterData: { status: "approved", is_published: true, published_url: publishedUrl },
        metadata: { entity_type: "offer", record_id: id, outcome: "success" }
      });
      return (await attachSignedUrls([updated as CanonicalRow]))[0]!;
    }

    const biz = record as CanonicalBusinessRow;
    const catSlug = NV_BIZ_CAT_MAP[biz.business_category] ?? biz.business_category;
    let { data: cat } = await nv.from("business_categories").select("id").eq("slug", catSlug).maybeSingle();
    if (!cat) {
      const { data: fallback } = await nv.from("business_categories").select("id").limit(1).maybeSingle();
      cat = fallback;
    }
    if (!cat) throw new Error("No business_categories found in Neighbourhood Voice database.");

    let suburbId: string | null = null;
    if (biz.suburb) {
      const { data: sub } = await nv.from("suburbs").select("id").ilike("name", biz.suburb).maybeSingle();
      suburbId = sub?.id ?? null;
    }

    const { data: saved, error } = await nv
      .from("businesses")
      .upsert(
        {
          slug: biz.slug,
          business_name: biz.business_name,
          business_category_id: cat.id,
          suburb_id: suburbId,
          contact_name: biz.contact_name,
          mobile: biz.phone,
          email: biz.email,
          website_url: biz.website_url,
          facebook_url: biz.facebook_url,
          instagram_url: biz.instagram_url,
          linkedin_url: biz.linkedin_url,
          address_line_1: biz.address,
          description: biz.description,
          cover_image_url: effectiveImageUrl,
          tags: biz.tags ?? [],
          members_only: false,
          status: "published"
        },
        { onConflict: "slug" }
      )
      .select("id, slug")
      .single();
    if (error) throw new Error(error.message);

    const publishedUrl = `https://www.neighbourhoodvoice.com.au/services/directory/${saved.slug}`;
    const { data: updated } = await sb
      .from("businesses")
      .update({
        status: "approved",
        is_published: true,
        published_url: publishedUrl,
        published_at: nowIso,
        external_record_id: saved.id,
        last_publish_error: null,
        updated_by: actorLabel
      })
      .eq("id", id)
      .select("*")
      .single();
    await writeAuditLog({
      actorType: actorTypeFromLabel(actorLabel),
      actorId: null,
      actorLabel,
      action: "canonical.published",
      resourceType: "business",
      resourceId: id,
      beforeData: { status: record.status, is_published: record.is_published },
      afterData: { status: "approved", is_published: true, published_url: publishedUrl },
      metadata: { entity_type: "business", record_id: id, outcome: "success" }
    });
    return (await attachSignedUrls([updated as CanonicalRow]))[0]!;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Publication failed.";
    await sb
      .from(tableName(type))
      .update({ last_publish_error: msg, updated_by: actorLabel })
      .eq("id", id);
    await writeAuditLog({
      actorType: actorTypeFromLabel(actorLabel),
      actorId: null,
      actorLabel,
      action: "canonical.publish_failed",
      resourceType: type,
      resourceId: id,
      beforeData: { status: record.status },
      afterData: { status: record.status },
      metadata: { entity_type: type, record_id: id, outcome: "failed", failure_reason: msg }
    });
    throw new AppError("NV_PUBLISH_ERROR", msg, 502);
  }
}

export async function approveAndPublishCanonicalRecord(
  type: CanonicalContentType,
  id: string,
  actorLabel: string,
  reviewNotes?: string
): Promise<CanonicalRow> {
  const sb = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const { error } = await sb
    .from(tableName(type))
    .update({
      status: "approved",
      approved_at: nowIso,
      approved_by: actorLabel,
      ...(reviewNotes !== undefined ? { review_notes: reviewNotes || null } : {}),
      updated_by: actorLabel
    })
    .eq("id", id);
  if (error) throw new AppError("DB_UPDATE_ERROR", error.message, 500);
  return publishCanonicalRecordToNV(type, id, actorLabel);
}

export async function bulkPublishCanonicalRecordsToNV(
  type: CanonicalContentType,
  ids: string[],
  actorLabel: string
) {
  if (!ids || ids.length === 0) {
    throw new ValidationError("At least one record ID is required.");
  }

  const uniqueIds = [...new Set(ids)];
  const published: Array<{ id: string; title: string; published_url: string | null }> = [];
  const failed: Array<{ id: string; title: string; reason: string }> = [];

  for (const id of uniqueIds) {
    try {
      const res = await publishCanonicalRecordToNV(type, id, actorLabel);
      published.push({
        id: res.id,
        title: getTitle(res, type),
        published_url: res.published_url
      });
    } catch (err) {
      let title = id;
      try {
        const rec = await getCanonicalRecord(type, id);
        title = getTitle(rec, type);
      } catch {
        // Record may not exist
      }
      failed.push({
        id,
        title,
        reason: err instanceof Error ? err.message : "Publication failed."
      });
    }
  }

  return {
    requested_count: uniqueIds.length,
    published_count: published.length,
    failed_count: failed.length,
    published,
    failed
  };
}

export async function recordExternalPublicationOutcome(
  type: CanonicalContentType,
  id: string,
  outcome: {
    success: boolean;
    published_url?: string | null;
    external_record_id?: string | null;
    published_at?: string | null;
    error_message?: string | null;
  },
  actorLabel: string
): Promise<CanonicalRow> {
  const existing = await getCanonicalRecord(type, id);
  const sb = getSupabaseAdmin();
  const patch: Record<string, unknown> = { updated_by: actorLabel };

  if (outcome.success) {
    if (!outcome.published_url) {
      throw new ValidationError("published_url is required when reporting successful publication.");
    }
    patch.status = "approved";
    patch.is_published = true;
    patch.published_url = validateExternalHttpUrl(outcome.published_url, "published_url");
    patch.published_at = outcome.published_at ?? new Date().toISOString();
    patch.external_record_id = outcome.external_record_id ?? null;
    patch.last_publish_error = null;
  } else {
    // Never mark is_published = true on failure
    patch.last_publish_error = outcome.error_message ?? "Publication failed.";
  }

  const { data, error } = await sb.from(tableName(type)).update(patch).eq("id", id).select("*").single();
  if (error) throw new AppError("DB_UPDATE_ERROR", error.message, 500);
  await writeAuditLog({
    actorType: actorTypeFromLabel(actorLabel),
    actorId: null,
    actorLabel,
    action: outcome.success ? "canonical.published" : "canonical.publish_failed",
    resourceType: type,
    resourceId: id,
    beforeData: { status: existing.status, is_published: existing.is_published },
    afterData: { status: (data as CanonicalRow).status, is_published: (data as CanonicalRow).is_published },
    metadata: {
      entity_type: type,
      record_id: id,
      outcome: outcome.success ? "success" : "failed",
      failure_reason: outcome.success ? null : (patch.last_publish_error as string)
    }
  });
  return (await attachSignedUrls([data as CanonicalRow]))[0]!;
}
