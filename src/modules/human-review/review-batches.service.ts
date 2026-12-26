import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, NotFoundError } from "@/lib/errors";
import {
  BatchType,
  HumanReviewItem,
  HumanReviewOverviewMetrics,
  ReviewBatchSummary,
  ReviewContentType,
  ReviewDecisionRecord
} from "@/types/human-review";
import {
  computeBatchStatus,
  evaluateRecordReadiness,
  extractQaSummary
} from "./review-eligibility.service";

const TABLES: Array<{ type: ReviewContentType; table: string }> = [
  { type: "event", table: "events" },
  { type: "business", table: "businesses" },
  { type: "offer", table: "offers" },
  { type: "magazine", table: "magazines" }
];

function resolveDisplayImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${fileMatch[1]}&sz=w1200`;
  }
  const idMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${idMatch[1]}&sz=w1200`;
  }
  return trimmed;
}

function normalizeRecord(
  type: ReviewContentType,
  row: Record<string, unknown>,
  decision: ReviewDecisionRecord | null
): HumanReviewItem {
  const prepStatus = String(row.preparation_status ?? "pending");
  const prepVersion = Number(row.preparation_version ?? 0);
  const prepDraft = (row.preparation_draft as Record<string, unknown> | null) ?? null;
  const qa = extractQaSummary(prepStatus, prepVersion, prepDraft);
  const eligibility = evaluateRecordReadiness(type, row, decision);

  const storedImage = resolveDisplayImageUrl(
    (row.permanent_image_url as string | null) ??
      (row.cover_image_url as string | null) ??
      null
  );
  const fallbackImage = resolveDisplayImageUrl((row.image_url as string | null) ?? null) ?? storedImage ?? null;

  const title =
    type === "business"
      ? String(row.business_name ?? "Untitled Business")
      : String(row.title ?? "Untitled");

  const subtitle =
    type === "event"
      ? [row.venue, row.suburb].filter(Boolean).join(" • ") || null
      : type === "business"
        ? [row.business_category, row.suburb].filter(Boolean).join(" • ") || null
        : type === "offer"
          ? [row.business_name, row.suburb].filter(Boolean).join(" • ") || null
          : `${row.month ?? ""} ${row.year ?? ""}`.trim() || null;

  return {
    id: String(row.id),
    content_type: type,
    batch_id: (row.batch_id as string | null) ?? null,
    batch_name: (row.batch_name as string | null) ?? null,
    title,
    subtitle,
    description: (row.description as string | null) ?? null,
    short_description: (row.short_description as string | null) ?? null,
    category:
      type === "business"
        ? (row.business_category as string | null) ?? null
        : (row.category as string | null) ?? null,
    suburb: (row.suburb as string | null) ?? null,
    image_url: fallbackImage,
    stored_image_url: storedImage,
    image_path: (row.image_path as string | null) ?? null,
    source_url: (row.source_url as string | null) ?? null,
    status: String(row.status ?? "pending"),
    preparation_status: prepStatus,
    preparation_version: prepVersion,
    preparation_notes: (row.preparation_notes as string | null) ?? null,
    prepared_at: (row.prepared_at as string | null) ?? null,
    prepared_by: (row.prepared_by as string | null) ?? null,
    is_published: Boolean(row.is_published),
    published_url: (row.published_url as string | null) ?? null,
    published_at: (row.published_at as string | null) ?? null,
    last_publish_error: (row.last_publish_error as string | null) ?? null,
    created_by: String(row.created_by ?? "human"),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    starts_at: (row.starts_at as string | null) ?? null,
    ends_at: (row.ends_at as string | null) ?? null,
    venue: (row.venue as string | null) ?? null,
    address: (row.address as string | null) ?? null,
    organizer: (row.organizer as string | null) ?? null,
    is_free: row.is_free as boolean | undefined,
    ticket_price: (row.ticket_price as number | null) ?? null,
    ticket_url: (row.ticket_url as string | null) ?? null,
    booking_info: (row.booking_info as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    website_url: (row.website_url as string | null) ?? null,
    operating_hours: (row.operating_hours as string | null) ?? null,
    contact_name: (row.contact_name as string | null) ?? null,
    facebook_url: (row.facebook_url as string | null) ?? null,
    instagram_url: (row.instagram_url as string | null) ?? null,
    linkedin_url: (row.linkedin_url as string | null) ?? null,
    business_id: (row.business_id as string | null) ?? null,
    business_name: (row.business_name as string | null) ?? null,
    discount_info: (row.discount_info as string | null) ?? null,
    offer_terms: (row.offer_terms as string | null) ?? null,
    expires_at: (row.expires_at as string | null) ?? null,
    redemption_instructions: (row.redemption_instructions as string | null) ?? null,
    edition_number: (row.edition_number as number | null) ?? null,
    month: (row.month as string | null) ?? null,
    year: (row.year as number | null) ?? null,
    feature: (row.feature as string | null) ?? null,
    pdf_url: (row.pdf_url as string | null) ?? null,
    cover_image_url: (row.cover_image_url as string | null) ?? null,
    decision,
    qa,
    eligibility,
    original_snapshot: (row.original_snapshot as Record<string, unknown> | null) ?? null,
    raw: row
  };
}

export async function listReviewBatches(
  filters?: {
    status?: string;
    batchType?: string;
    search?: string;
    sort?: "newest" | "oldest" | "awaiting" | "updated";
  },
  allowAutoSync = true
): Promise<{ batches: ReviewBatchSummary[]; metrics: HumanReviewOverviewMetrics }> {
  const sb = getSupabaseAdmin();

  const [batchesRes, decisionsRes, eventsRes, businessesRes, offersRes, magazinesRes, socialRes] = await Promise.all([
    sb.from("review_batches").select("*").order("created_at", { ascending: false }).limit(200),
    sb.from("review_decisions").select("*"),
    sb.from("events").select("id, batch_id, status, preparation_status, is_published, last_publish_error, permanent_image_url, image_url, published_at, title, suburb"),
    sb.from("businesses").select("id, batch_id, status, preparation_status, is_published, last_publish_error, permanent_image_url, image_url, published_at, business_name, suburb"),
    sb.from("offers").select("id, batch_id, status, preparation_status, is_published, last_publish_error, permanent_image_url, image_url, published_at, title, suburb"),
    sb.from("magazines").select("id, batch_id, status, preparation_status, is_published, last_publish_error, cover_image_url, published_at, title, month, year"),
    sb.from("social_media_posts").select("id, batch_id, status, preparation_status, media_urls, published_at, title, platform")
  ]);

  if (batchesRes.error) throw new AppError("DB_ERROR", batchesRes.error.message, 500);
  if (eventsRes.error) throw new AppError("DB_ERROR", eventsRes.error.message, 500);
  if (businessesRes.error) throw new AppError("DB_ERROR", businessesRes.error.message, 500);
  if (offersRes.error) throw new AppError("DB_ERROR", offersRes.error.message, 500);
  if (magazinesRes.error) throw new AppError("DB_ERROR", magazinesRes.error.message, 500);
  if (socialRes.error) throw new AppError("DB_ERROR", socialRes.error.message, 500);

  const decisionsMap = new Map<string, ReviewDecisionRecord>();
  for (const d of (decisionsRes.data ?? []) as ReviewDecisionRecord[]) {
    decisionsMap.set(`${d.batch_id}:${d.content_type}:${d.record_id}`, d);
  }

  const allTypedRows: Array<{ type: ReviewContentType; row: Record<string, unknown> }> = [
    ...(eventsRes.data ?? []).map((row) => ({ type: "event" as const, row })),
    ...(businessesRes.data ?? []).map((row) => ({ type: "business" as const, row })),
    ...(offersRes.data ?? []).map((row) => ({ type: "offer" as const, row })),
    ...(magazinesRes.data ?? []).map((row) => ({ type: "magazine" as const, row })),
    ...(socialRes.data ?? []).map((row) => ({
      type: "social_media" as const,
      row: {
        ...row,
        is_published: row.status === "Published",
        image_url: Array.isArray(row.media_urls) ? (row.media_urls[0] ?? null) : null
      }
    }))
  ];

  // Overview metrics across the platform
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  let publishedThisMonth = 0;
  let unbatchedCount = 0;

  let unbatchedDaily = 0;
  let unbatchedMag = 0;

  const rowsByBatch = new Map<string, Array<{ type: ReviewContentType; row: Record<string, unknown> }>>();
  for (const entry of allTypedRows) {
    const bId = entry.row.batch_id as string | null;
    const prep = String(entry.row.preparation_status ?? "");
    const isQaReady =
      entry.type === "magazine"
        ? prep === "prepared" || prep === "qa_passed" || prep === "ready"
        : prep === "qa_passed" || prep === "ready";
    if (bId) {
      const list = rowsByBatch.get(bId) ?? [];
      list.push(entry);
      rowsByBatch.set(bId, list);
    } else if (!entry.row.is_published && entry.row.status !== "rejected" && isQaReady) {
      unbatchedCount += 1;
      if (entry.type === "magazine") unbatchedMag += 1;
      else unbatchedDaily += 1;
    }

    if (entry.row.is_published && entry.row.published_at) {
      const dt = new Date(String(entry.row.published_at));
      if (!Number.isNaN(dt.getTime()) && dt >= startOfMonth) {
        publishedThisMonth += 1;
      }
    }
  }

  if (allowAutoSync && (unbatchedDaily > 0 || unbatchedMag > 0)) {
    if (unbatchedDaily > 0) {
      await createOrSyncReviewBatch({ batch_type: "daily_content", actorLabel: "System Sync" });
    }
    if (unbatchedMag > 0) {
      await createOrSyncReviewBatch({ batch_type: "magazine", actorLabel: "System Sync" });
    }
    return listReviewBatches(filters, false);
  }

  const unpublishedMag = (magazinesRes.data ?? []).find((m) => !m.is_published && m.status !== "rejected");
  const nextMagazineEdition = unpublishedMag
    ? `${unpublishedMag.month} ${unpublishedMag.year}`
    : (magazinesRes.data?.[0] ? `${magazinesRes.data[0].month} ${magazinesRes.data[0].year}` : null);

  let batches: ReviewBatchSummary[] = (batchesRes.data ?? []).map((b) => {
    const items = rowsByBatch.get(b.id) ?? [];
    let events = 0;
    let businesses = 0;
    let offers = 0;
    let magazines = 0;
    let social_media = 0;
    let approved = 0;
    let rejected = 0;
    let revision_requested = 0;
    let deferred = 0;
    let published = 0;
    let failed = 0;
    const preview_images: string[] = [];

    for (const { type, row } of items) {
      if (type === "event") events += 1;
      else if (type === "business") businesses += 1;
      else if (type === "offer") offers += 1;
      else if (type === "magazine") magazines += 1;
      else if (type === "social_media") social_media += 1;

      const img = resolveDisplayImageUrl(
        (row.permanent_image_url as string | null) ??
          (row.cover_image_url as string | null) ??
          (row.image_url as string | null)
      );
      if (img && preview_images.length < 3) preview_images.push(img);

      if (row.is_published) published += 1;
      if (row.last_publish_error) failed += 1;

      const dec = decisionsMap.get(`${b.id}:${type}:${String(row.id)}`);
      if (dec?.decision === "approved") approved += 1;
      else if (dec?.decision === "rejected" || row.status === "rejected") rejected += 1;
      else if (dec?.decision === "revision_requested") revision_requested += 1;
      else if (dec?.decision === "deferred") deferred += 1;
    }

    const total = items.length;
    const reviewed = approved + rejected + revision_requested + deferred;
    const remaining = Math.max(0, total - approved - rejected);
    const derivedStatus =
      b.review_status === "archived"
        ? "archived"
        : computeBatchStatus({
            total,
            approved,
            rejected,
            revisionRequested: revision_requested,
            published,
            failed,
            deferred
          });

    return {
      id: b.id,
      name: b.name,
      batch_type: b.batch_type as BatchType,
      review_status: derivedStatus,
      geographic_scope: b.geographic_scope,
      qa_completed_at: b.qa_completed_at,
      notification_sent_at: b.notification_sent_at,
      completed_at: b.completed_at,
      notes: b.notes,
      created_by: b.created_by,
      completed_by: b.completed_by,
      created_at: b.created_at,
      updated_at: b.updated_at,
      counts: {
        total,
        events,
        businesses,
        offers,
        magazines,
        social_media,
        reviewed,
        approved,
        rejected,
        revision_requested,
        deferred,
        published,
        failed,
        remaining
      },
      preview_images
    };
  });

  const batchesAwaitingReview = batches.filter(
    (b) => b.counts.remaining > 0 && b.review_status !== "completed" && b.review_status !== "archived"
  ).length;
  const itemsAwaitingReview = batches
    .filter((b) => b.review_status !== "completed" && b.review_status !== "archived")
    .reduce((acc, b) => acc + b.counts.remaining, 0);

  if (filters?.status && filters.status !== "all") {
    batches = batches.filter((b) => b.review_status === filters.status);
  }
  if (filters?.batchType && filters.batchType !== "all") {
    batches = batches.filter((b) => b.batch_type === filters.batchType);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    batches = batches.filter((b) => {
      if (b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q)) return true;
      const items = rowsByBatch.get(b.id) ?? [];
      return items.some(({ row }) =>
        String(row.title ?? row.business_name ?? "").toLowerCase().includes(q) ||
        String(row.suburb ?? "").toLowerCase().includes(q)
      );
    });
  }

  if (filters?.sort === "oldest") {
    batches.sort((a, b) => a.created_at.localeCompare(b.created_at));
  } else if (filters?.sort === "awaiting") {
    batches.sort((a, b) => b.counts.remaining - a.counts.remaining);
  } else if (filters?.sort === "updated") {
    batches.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  return {
    batches,
    metrics: {
      batches_awaiting_review: batchesAwaitingReview,
      items_awaiting_review: itemsAwaitingReview,
      published_this_month: publishedThisMonth,
      next_magazine_edition: nextMagazineEdition,
      unbatched_count: unbatchedCount
    }
  };
}

export async function getReviewBatchDetail(batchId: string): Promise<{
  batch: ReviewBatchSummary;
  items: HumanReviewItem[];
}> {
  const sb = getSupabaseAdmin();
  const { data: batchRow, error: bErr } = await sb
    .from("review_batches")
    .select("*")
    .eq("id", batchId)
    .maybeSingle();

  if (bErr) throw new AppError("DB_ERROR", bErr.message, 500);
  if (!batchRow) throw new NotFoundError("This review batch could not be found.");

  const [decisionsRes, ...tableResults] = await Promise.all([
    sb.from("review_decisions").select("*").eq("batch_id", batchId),
    ...TABLES.map((t) => sb.from(t.table).select("*").eq("batch_id", batchId).order("created_at", { ascending: true }))
  ]);

  const decisionsMap = new Map<string, ReviewDecisionRecord>();
  for (const d of (decisionsRes.data ?? []) as ReviewDecisionRecord[]) {
    decisionsMap.set(`${d.content_type}:${d.record_id}`, d);
  }

  const items: HumanReviewItem[] = [];
  TABLES.forEach((t, idx) => {
    const rows = (tableResults[idx]?.data ?? []) as Array<Record<string, unknown>>;
    for (const row of rows) {
      const dec = decisionsMap.get(`${t.type}:${String(row.id)}`) ?? null;
      items.push(normalizeRecord(t.type, row, dec));
    }
  });

  const events = items.filter((i) => i.content_type === "event").length;
  const businesses = items.filter((i) => i.content_type === "business").length;
  const offers = items.filter((i) => i.content_type === "offer").length;
  const magazines = items.filter((i) => i.content_type === "magazine").length;
  const approved = items.filter((i) => i.decision?.decision === "approved").length;
  const rejected = items.filter((i) => i.decision?.decision === "rejected" || i.status === "rejected").length;
  const revision_requested = items.filter((i) => i.decision?.decision === "revision_requested").length;
  const deferred = items.filter((i) => i.decision?.decision === "deferred").length;
  const published = items.filter((i) => i.is_published).length;
  const failed = items.filter((i) => Boolean(i.last_publish_error)).length;
  const total = items.length;
  const reviewed = approved + rejected + revision_requested + deferred;
  const remaining = Math.max(0, total - approved - rejected);
  const preview_images = items
    .map((i) => i.stored_image_url ?? i.image_url)
    .filter((u): u is string => Boolean(u))
    .slice(0, 3);

  const derivedStatus =
    batchRow.review_status === "archived"
      ? "archived"
      : computeBatchStatus({
          total,
          approved,
          rejected,
          revisionRequested: revision_requested,
          published,
          failed,
          deferred
        });

  return {
    batch: {
      id: batchRow.id,
      name: batchRow.name,
      batch_type: batchRow.batch_type as BatchType,
      review_status: derivedStatus,
      geographic_scope: batchRow.geographic_scope,
      qa_completed_at: batchRow.qa_completed_at,
      notification_sent_at: batchRow.notification_sent_at,
      completed_at: batchRow.completed_at,
      notes: batchRow.notes,
      created_by: batchRow.created_by,
      completed_by: batchRow.completed_by,
      created_at: batchRow.created_at,
      updated_at: batchRow.updated_at,
      counts: {
        total,
        events,
        businesses,
        offers,
        magazines,
        social_media: 0,
        reviewed,
        approved,
        rejected,
        revision_requested,
        deferred,
        published,
        failed,
        remaining
      },
      preview_images
    },
    items
  };
}

export async function createOrSyncReviewBatch(input: {
  name?: string;
  batch_type?: BatchType;
  geographic_scope?: string;
  actorLabel: string;
  markNotificationSent?: boolean;
}) {
  const sb = getSupabaseAdmin();
  const batchType: BatchType = input.batch_type ?? "daily_content";
  const todayLabel = new Date().toLocaleDateString("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Australia/Sydney"
  });
  const name =
    input.name?.trim() ||
    (batchType === "magazine"
      ? `Magazine Edition — ${todayLabel}`
      : batchType === "social_media"
        ? `Social Media — ${todayLabel}`
        : `Daily Content — ${todayLabel}`);

  // Idempotent check: reuse existing active awaiting_review batch with same name & type
  const { data: existing } = await sb
    .from("review_batches")
    .select("*")
    .eq("name", name)
    .eq("batch_type", batchType)
    .in("review_status", ["awaiting_review", "in_review"])
    .maybeSingle();

  let batch = existing;
  if (!batch) {
    const { data: created, error } = await sb
      .from("review_batches")
      .insert({
        name,
        batch_type: batchType,
        geographic_scope: input.geographic_scope ?? "Eastern Suburbs",
        qa_completed_at: new Date().toISOString(),
        notification_sent_at: input.markNotificationSent ? new Date().toISOString() : null,
        created_by: input.actorLabel
      })
      .select("*")
      .single();
    if (error) throw new AppError("DB_ERROR", error.message, 500);
    batch = created;
  }

  // Assign unbatched, unpublished, non-rejected records into this batch
  let assignedCount = 0;
  if (batchType === "social_media") {
    const { data: updated } = await sb
      .from("social_media_posts")
      .update({ batch_id: batch.id })
      .is("batch_id", null)
      .eq("preparation_status", "ready")
      .eq("status", "Pending Review")
      .select("id");
    assignedCount = (updated ?? []).length;
  } else {
    const targetTypes =
      batchType === "magazine"
        ? [{ type: "magazine", table: "magazines" }]
        : [
            { type: "event", table: "events" },
            { type: "business", table: "businesses" },
            { type: "offer", table: "offers" }
          ];

    const allowedPrepStatuses =
      batchType === "magazine" ? ["prepared", "qa_passed", "ready"] : ["qa_passed", "ready"];

    for (const t of targetTypes) {
      const { data: updated } = await sb
        .from(t.table)
        .update({ batch_id: batch.id, batch_name: batch.name })
        .is("batch_id", null)
        .eq("is_published", false)
        .neq("status", "rejected")
        .in("preparation_status", allowedPrepStatuses)
        .select("id");
      assignedCount += (updated ?? []).length;
    }
  }

  return {
    batch_id: batch.id as string,
    batch_name: batch.name as string,
    assigned_count: assignedCount,
    review_url: `/human-review/${batch.id}`
  };
}
