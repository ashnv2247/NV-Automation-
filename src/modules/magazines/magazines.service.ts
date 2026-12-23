import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { slugify, validateExternalHttpUrl } from "@/lib/security/url";
import { writeAuditLog } from "@/modules/audit/audit.service";

export type MagazineWorkflowStatus = "pending" | "approved" | "rejected";

export interface MagazineRow {
  id: string;
  title: string;
  slug: string;
  edition_number: number | null;
  month: string;
  year: number;
  feature: string | null;
  description: string | null;
  cover_image_url: string | null;
  pdf_url: string;
  source_url: string | null;
  status: MagazineWorkflowStatus;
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

export interface ListMagazinesFilter {
  status?: MagazineWorkflowStatus;
  is_published?: boolean;
  search?: string;
  page?: number;
  pageSize?: number;
}

function actorTypeFromLabel(label: string): "human" | "agent" | "system" {
  return label.startsWith("MUSE-") ? "agent" : "human";
}

function generateSlug(title: string): string {
  const base = slugify(title) || "magazine";
  const suffix = randomUUID().slice(0, 6);
  return `${base}-${suffix}`;
}

export async function listMagazines(filter: ListMagazinesFilter = {}) {
  const sb = getSupabaseAdmin();
  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filter.pageSize ?? 25));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = sb.from("magazines").select("*", { count: "exact" });

  if (filter.status) {
    query = query.eq("status", filter.status);
  }
  if (typeof filter.is_published === "boolean") {
    query = query.eq("is_published", filter.is_published);
  }
  if (filter.search?.trim()) {
    const q = filter.search.trim().replaceAll(",", " ");
    query = query.or(
      `title.ilike.%${q}%,month.ilike.%${q}%,feature.ilike.%${q}%,description.ilike.%${q}%`
    );
  }

  const { data, error, count } = await query
    .order("year", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw new AppError("DATABASE_ERROR", error.message, 500);

  return {
    items: (data ?? []) as MagazineRow[],
    total: count ?? 0,
    page,
    pageSize
  };
}

export async function getMagazine(id: string): Promise<MagazineRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("magazines").select("*").eq("id", id).maybeSingle();
  if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
  if (!data) throw new NotFoundError(`Magazine "${id}" not found.`);
  return data as MagazineRow;
}

export async function createMagazine(
  input: Record<string, unknown>,
  actorLabel: string
): Promise<MagazineRow> {
  const sb = getSupabaseAdmin();

  const title = String(input.title ?? "").trim();
  if (!title) throw new ValidationError("Magazine title is required.");

  const month = String(input.month ?? "").trim();
  if (!month) throw new ValidationError("Magazine month is required.");

  const year = Number(input.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new ValidationError("Valid magazine year is required.");
  }

  const pdfUrl = String(input.pdf_url ?? "").trim();
  if (!pdfUrl) throw new ValidationError("Magazine PDF URL is required.");
  validateExternalHttpUrl(pdfUrl);

  const coverImageUrl = input.cover_image_url ? String(input.cover_image_url).trim() : null;
  if (coverImageUrl) validateExternalHttpUrl(coverImageUrl);

  const sourceUrl = input.source_url ? String(input.source_url).trim() : null;
  if (sourceUrl) validateExternalHttpUrl(sourceUrl);

  const editionRaw = input.edition_number;
  const editionNumber =
    editionRaw !== undefined && editionRaw !== null && editionRaw !== ""
      ? Number(editionRaw)
      : null;

  const slug = input.slug ? slugify(String(input.slug)) : generateSlug(title);

  const { data, error } = await sb
    .from("magazines")
    .insert({
      title,
      slug,
      edition_number: editionNumber,
      month,
      year,
      feature: input.feature ? String(input.feature).trim() : null,
      description: input.description ? String(input.description).trim() : null,
      cover_image_url: coverImageUrl,
      pdf_url: pdfUrl,
      source_url: sourceUrl,
      status: "pending",
      is_published: false,
      created_by: actorLabel,
      updated_by: actorLabel
    })
    .select("*")
    .single();

  if (error) throw new AppError("DATABASE_ERROR", error.message, 500);

  await writeAuditLog({
    actorType: actorTypeFromLabel(actorLabel),
    actorId: null,
    actorLabel,
    action: "magazine.created",
    resourceType: "magazine",
    resourceId: data.id,
    beforeData: null,
    afterData: { status: "pending", title },
    metadata: { entity_type: "magazine", record_id: data.id }
  });

  return data as MagazineRow;
}

export async function updateMagazine(
  id: string,
  patch: Record<string, unknown>,
  actorLabel: string
): Promise<MagazineRow> {
  const existing = await getMagazine(id);
  const sb = getSupabaseAdmin();

  const updateFields: Record<string, unknown> = { updated_by: actorLabel };
  const allowed = [
    "title",
    "edition_number",
    "month",
    "year",
    "feature",
    "description",
    "cover_image_url",
    "pdf_url",
    "source_url",
    "review_notes"
  ];

  for (const key of allowed) {
    if (key in patch) {
      let val = patch[key];
      if (val === "") val = null;
      if ((key === "pdf_url" || key === "cover_image_url" || key === "source_url") && typeof val === "string") {
        validateExternalHttpUrl(val);
      }
      if (key === "year" && val !== null) val = Number(val);
      if (key === "edition_number" && val !== null) val = Number(val);
      updateFields[key] = val;
    }
  }

  const { data, error } = await sb
    .from("magazines")
    .update(updateFields)
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw new AppError("DATABASE_ERROR", error.message, 500);

  await writeAuditLog({
    actorType: actorTypeFromLabel(actorLabel),
    actorId: null,
    actorLabel,
    action: "magazine.updated",
    resourceType: "magazine",
    resourceId: id,
    beforeData: { title: existing.title, status: existing.status },
    afterData: updateFields,
    metadata: { entity_type: "magazine", record_id: id }
  });

  return data as MagazineRow;
}

export async function approveAndPublishMagazine(
  id: string,
  actorLabel: string,
  reviewNotes?: string
): Promise<MagazineRow> {
  const existing = await getMagazine(id);
  const sb = getSupabaseAdmin();
  const nowIso = new Date().toISOString();

  // 1. Record approval first
  const { error: approveError } = await sb
    .from("magazines")
    .update({
      status: "approved",
      approved_at: nowIso,
      approved_by: actorLabel,
      ...(reviewNotes !== undefined ? { review_notes: reviewNotes || null } : {}),
      updated_by: actorLabel
    })
    .eq("id", id);

  if (approveError) throw new AppError("DATABASE_ERROR", approveError.message, 500);

  // 2. Post immediately to Neighbourhood Voice
  const nvUrl = process.env.NV_SUPABASE_URL;
  const nvKey = process.env.NV_SUPABASE_SERVICE_ROLE_KEY;
  if (!nvUrl || !nvKey) {
    const errMsg = "NV_SUPABASE_URL and NV_SUPABASE_SERVICE_ROLE_KEY are not configured.";
    await sb
      .from("magazines")
      .update({ last_publish_error: errMsg, updated_by: actorLabel })
      .eq("id", id);
    throw new AppError("NV_NOT_CONFIGURED", errMsg, 500);
  }

  const nv = createClient(nvUrl, nvKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const { data: saved, error: nvError } = await nv
      .from("magazines")
      .upsert(
        {
          slug: existing.slug,
          title: existing.title,
          edition_number: existing.edition_number,
          month: existing.month,
          year: existing.year,
          feature: existing.feature,
          description: existing.description,
          cover_image_url: existing.cover_image_url,
          pdf_url: existing.pdf_url,
          status: "published",
          published_at: nowIso
        },
        { onConflict: "slug" }
      )
      .select("id, slug, published_at")
      .single();

    if (nvError) throw new Error(nvError.message);

    const publishedUrl = `https://www.neighbourhoodvoice.com.au/magazine/${saved.slug}`;
    const { data: updated, error: updateError } = await sb
      .from("magazines")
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

    if (updateError) throw new AppError("DATABASE_ERROR", updateError.message, 500);

    await writeAuditLog({
      actorType: actorTypeFromLabel(actorLabel),
      actorId: null,
      actorLabel,
      action: "magazine.approved_and_published",
      resourceType: "magazine",
      resourceId: id,
      beforeData: { status: existing.status, is_published: existing.is_published },
      afterData: { status: "approved", is_published: true, published_url: publishedUrl },
      metadata: { entity_type: "magazine", record_id: id, outcome: "success" }
    });

    return updated as MagazineRow;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to publish magazine to Neighbourhood Voice.";
    await sb
      .from("magazines")
      .update({ last_publish_error: message, updated_by: actorLabel })
      .eq("id", id);

    await writeAuditLog({
      actorType: actorTypeFromLabel(actorLabel),
      actorId: null,
      actorLabel,
      action: "magazine.publish_failed",
      resourceType: "magazine",
      resourceId: id,
      beforeData: { status: existing.status, is_published: existing.is_published },
      afterData: { last_publish_error: message },
      metadata: { entity_type: "magazine", record_id: id, outcome: "failure" }
    });

    throw new AppError("NV_PUBLISH_FAILED", message, 502);
  }
}

export async function rejectMagazine(
  id: string,
  actorLabel: string,
  reviewNotes?: string
): Promise<MagazineRow> {
  const existing = await getMagazine(id);
  const sb = getSupabaseAdmin();

  const { data, error } = await sb
    .from("magazines")
    .update({
      status: "rejected",
      review_notes: reviewNotes ?? existing.review_notes,
      updated_by: actorLabel
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw new AppError("DATABASE_ERROR", error.message, 500);

  await writeAuditLog({
    actorType: actorTypeFromLabel(actorLabel),
    actorId: null,
    actorLabel,
    action: "magazine.rejected",
    resourceType: "magazine",
    resourceId: id,
    beforeData: { status: existing.status },
    afterData: { status: "rejected" },
    metadata: { entity_type: "magazine", record_id: id }
  });

  return data as MagazineRow;
}

export async function reopenMagazine(id: string, actorLabel: string): Promise<MagazineRow> {
  const existing = await getMagazine(id);
  const sb = getSupabaseAdmin();

  const { data, error } = await sb
    .from("magazines")
    .update({
      status: "pending",
      updated_by: actorLabel
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw new AppError("DATABASE_ERROR", error.message, 500);

  await writeAuditLog({
    actorType: actorTypeFromLabel(actorLabel),
    actorId: null,
    actorLabel,
    action: "magazine.reopened",
    resourceType: "magazine",
    resourceId: id,
    beforeData: { status: existing.status },
    afterData: { status: "pending" },
    metadata: { entity_type: "magazine", record_id: id }
  });

  return data as MagazineRow;
}

export async function bulkApproveAndPublishMagazines(ids: string[], actorLabel: string) {
  const published: MagazineRow[] = [];
  const failed: Array<{ id: string; error: string }> = [];

  for (const id of ids) {
    try {
      const row = await approveAndPublishMagazine(id, actorLabel);
      published.push(row);
    } catch (err) {
      failed.push({ id, error: err instanceof Error ? err.message : "Failed to publish" });
    }
  }

  return {
    published_count: published.length,
    failed_count: failed.length,
    published,
    failed
  };
}

export async function bulkRejectMagazines(ids: string[], actorLabel: string, reviewNotes?: string) {
  const updated: MagazineRow[] = [];
  const failed: Array<{ id: string; error: string }> = [];

  for (const id of ids) {
    try {
      const row = await rejectMagazine(id, actorLabel, reviewNotes);
      updated.push(row);
    } catch (err) {
      failed.push({ id, error: err instanceof Error ? err.message : "Failed to reject" });
    }
  }

  return {
    updated_count: updated.length,
    failed_count: failed.length,
    updated,
    failed
  };
}

