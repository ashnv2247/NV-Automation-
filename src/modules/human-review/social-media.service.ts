import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { sweepStagedSocialMediaPosts } from "./social-media-staging.service";
import type {
  BSeriesAgentCode,
  SocialMediaContentType,
  SocialMediaPlatform,
  SocialMediaPost,
  SocialMediaPreparationDraft,
  SocialMediaPreparationStatus,
  SocialMediaSourceRecord,
  SocialMediaStatus,
  SocialMediaWorkflowStage
} from "@/types/social-media";

function resolveDisplayMediaUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return trimmed;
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

function normalizePost(row: Record<string, unknown>): SocialMediaPost {
  const mediaRaw = Array.isArray(row.media_urls) ? (row.media_urls as string[]) : [];
  const hashtagsRaw = Array.isArray(row.hashtags) ? (row.hashtags as string[]) : [];
  const sourceRaw = Array.isArray(row.source_records)
    ? (row.source_records as SocialMediaSourceRecord[])
    : [];

  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    caption: String(row.caption ?? ""),
    hashtags: hashtagsRaw.map((t) => String(t).trim()).filter(Boolean),
    platform: (row.platform === "Instagram" ? "Instagram" : "Facebook") as SocialMediaPlatform,
    media_urls: mediaRaw.map((u) => resolveDisplayMediaUrl(String(u))).filter(Boolean),
    source_url: (row.source_url as string | null) ?? null,
    batch_id: (row.batch_id as string | null) ?? null,
    status: String(row.status ?? "Pending Review") as SocialMediaStatus,
    review_feedback: (row.review_feedback as string | null) ?? null,
    reviewed_by: (row.reviewed_by as string | null) ?? null,
    reviewed_at: (row.reviewed_at as string | null) ?? null,
    published_url: (row.published_url as string | null) ?? null,
    published_at: (row.published_at as string | null) ?? null,
    content_type: (row.content_type as SocialMediaContentType | null) ?? null,
    content_date: (row.content_date as string | null) ?? null,
    assigned_agent: (row.assigned_agent as BSeriesAgentCode | null) ?? null,
    source_records: sourceRaw,
    preparation_status: (row.preparation_status as SocialMediaPreparationStatus | null) ?? null,
    preparation_draft: (row.preparation_draft as SocialMediaPreparationDraft | null) ?? null,
    preparation_version: Number(row.preparation_version ?? 0),
    qa_score: row.qa_score !== null && row.qa_score !== undefined ? Number(row.qa_score) : null,
    qa_feedback: (row.qa_feedback as string | null) ?? null,
    created_by: (row.created_by as string | null) ?? null,
    updated_by: (row.updated_by as string | null) ?? null,
    prepared_at: (row.prepared_at as string | null) ?? null,
    prepared_by: (row.prepared_by as string | null) ?? null,
    qa_completed_at: (row.qa_completed_at as string | null) ?? null,
    qa_completed_by: (row.qa_completed_by as string | null) ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  };
}

async function resolveSourceReferences(posts: SocialMediaPost[]): Promise<SocialMediaPost[]> {
  const idsByType: Record<"event" | "business" | "offer" | "magazine", Set<string>> = {
    event: new Set(),
    business: new Set(),
    offer: new Set(),
    magazine: new Set()
  };

  for (const post of posts) {
    for (const ref of post.source_records) {
      if (ref?.record_id && idsByType[ref.content_type]) {
        idsByType[ref.content_type].add(ref.record_id);
      }
    }
  }

  const sb = getSupabaseAdmin();
  const [eventsRes, businessesRes, offersRes, magazinesRes] = await Promise.all([
    idsByType.event.size > 0
      ? sb.from("events").select("id, title, published_url, starts_at").in("id", [...idsByType.event])
      : Promise.resolve({ data: [] }),
    idsByType.business.size > 0
      ? sb.from("businesses").select("id, business_name, published_url").in("id", [...idsByType.business])
      : Promise.resolve({ data: [] }),
    idsByType.offer.size > 0
      ? sb.from("offers").select("id, title, published_url").in("id", [...idsByType.offer])
      : Promise.resolve({ data: [] }),
    idsByType.magazine.size > 0
      ? sb.from("magazines").select("id, title, published_url").in("id", [...idsByType.magazine])
      : Promise.resolve({ data: [] })
  ]);

  const lookup = new Map<string, { title: string; published_url: string | null; event_date: string | null }>();
  for (const r of (eventsRes.data ?? []) as Array<Record<string, unknown>>) {
    lookup.set(`event:${r.id}`, {
      title: String(r.title ?? ""),
      published_url: (r.published_url as string | null) ?? null,
      event_date: (r.starts_at as string | null) ?? null
    });
  }
  for (const r of (businessesRes.data ?? []) as Array<Record<string, unknown>>) {
    lookup.set(`business:${r.id}`, {
      title: String(r.business_name ?? ""),
      published_url: (r.published_url as string | null) ?? null,
      event_date: null
    });
  }
  for (const r of (offersRes.data ?? []) as Array<Record<string, unknown>>) {
    lookup.set(`offer:${r.id}`, {
      title: String(r.title ?? ""),
      published_url: (r.published_url as string | null) ?? null,
      event_date: null
    });
  }
  for (const r of (magazinesRes.data ?? []) as Array<Record<string, unknown>>) {
    lookup.set(`magazine:${r.id}`, {
      title: String(r.title ?? ""),
      published_url: (r.published_url as string | null) ?? null,
      event_date: null
    });
  }

  return posts.map((post) => ({
    ...post,
    source_records: post.source_records.map((ref) => {
      const live = lookup.get(`${ref.content_type}:${ref.record_id}`);
      if (!live) {
        return {
          ...ref,
          available: false
        };
      }
      return {
        ...ref,
        title: live.title || ref.title,
        published_url: live.published_url ?? ref.published_url ?? null,
        event_date: live.event_date ?? ref.event_date ?? null,
        available: true
      };
    })
  }));
}

export function deriveSocialStage(post: SocialMediaPost): SocialMediaWorkflowStage {
  if (post.status === "Published") return "published";
  if (post.status === "Rejected") return "archive";
  if (post.status === "Approved") return "ready_to_publish";
  if (post.preparation_status === "pending") return "planning";
  if (
    post.preparation_status === "in_progress" ||
    post.preparation_status === "needs_revision" ||
    post.preparation_status === "failed"
  ) {
    return "preparation";
  }
  if (post.preparation_status === "pending_qa") return "qa";
  return "human_review";
}

export async function listSocialMediaPosts(filters?: {
  stage?: SocialMediaWorkflowStage | "all";
  status?: string;
  platform?: string;
  contentType?: string;
  assignedAgent?: string;
  batchId?: string;
  humanReviewOnly?: boolean;
  search?: string;
}): Promise<{
  posts: SocialMediaPost[];
  counts: {
    total: number;
    pending: number;
    approved: number;
    needs_revision: number;
    rejected: number;
    published: number;
    stages: Record<SocialMediaWorkflowStage, number>;
  };
}> {
  const sb = getSupabaseAdmin();
  // Opportunistically process any staged or pending-cleanup social media posters
  try {
    await sweepStagedSocialMediaPosts(5);
  } catch {
    // Non-blocking: UI still renders current DB state if a worker sweep encounters an issue
  }

  let query = sb
    .from("social_media_posts")
    .select("*")
    .order("content_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(300);

  if (filters?.batchId) {
    query = query.eq("batch_id", filters.batchId);
  }

  const { data, error } = await query;
  if (error) throw new AppError("DB_ERROR", error.message, 500);

  const normalized = ((data ?? []) as Array<Record<string, unknown>>).map(normalizePost);

  const stages: Record<SocialMediaWorkflowStage, number> = {
    planning: 0,
    preparation: 0,
    qa: 0,
    human_review: 0,
    ready_to_publish: 0,
    published: 0,
    archive: 0
  };
  for (const post of normalized) {
    stages[deriveSocialStage(post)] += 1;
  }

  const counts = {
    total: normalized.length,
    pending: normalized.filter((p) => p.status === "Pending Review").length,
    approved: normalized.filter((p) => p.status === "Approved").length,
    needs_revision: normalized.filter((p) => p.status === "Needs Revision").length,
    rejected: normalized.filter((p) => p.status === "Rejected").length,
    published: normalized.filter((p) => p.status === "Published").length,
    stages
  };

  let filtered = normalized;
  if (filters?.humanReviewOnly) {
    filtered = filtered.filter((p) => {
      if (p.preparation_status === null) {
        return true; // Preserve legacy social media posts
      }
      return p.preparation_status === "ready" && p.status === "Pending Review" && p.batch_id !== null;
    });
  }
  if (filters?.stage && filters.stage !== "all") {
    filtered = filtered.filter((p) => deriveSocialStage(p) === filters.stage);
  }
  if (filters?.status && filters.status !== "all") {
    filtered = filtered.filter((p) => p.status === filters.status);
  }
  if (filters?.platform && filters.platform !== "all") {
    filtered = filtered.filter((p) => p.platform === filters.platform);
  }
  if (filters?.contentType && filters.contentType !== "all") {
    filtered = filtered.filter((p) => p.content_type === filters.contentType);
  }
  if (filters?.assignedAgent && filters.assignedAgent !== "all") {
    filtered = filtered.filter((p) => p.assigned_agent === filters.assignedAgent);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.hashtags.some((h) => h.toLowerCase().includes(q)) ||
        (p.content_type?.toLowerCase().includes(q) ?? false) ||
        (p.assigned_agent?.toLowerCase().includes(q) ?? false)
    );
  }

  const posts = await resolveSourceReferences(filtered);
  return { posts, counts };
}

export async function updateSocialMediaPost(input: {
  id: string;
  title?: string;
  caption?: string;
  hashtags?: string[];
  content_date?: string | null;
  assigned_agent?: BSeriesAgentCode | null;
  status?: SocialMediaStatus;
  review_feedback?: string | null;
  published_url?: string | null;
  action?: "edit" | "approve" | "request_revision" | "reject" | "confirm_published";
  reviewerId: string;
  reviewerName: string;
}): Promise<SocialMediaPost> {
  const sb = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await sb
    .from("social_media_posts")
    .select("*")
    .eq("id", input.id)
    .maybeSingle();

  if (fetchErr) throw new AppError("DB_ERROR", fetchErr.message, 500);
  if (!existing) throw new NotFoundError("Social media post not found.");

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    updated_by: input.reviewerName
  };

  if (input.title !== undefined) {
    if (!input.title.trim()) throw new ValidationError("Title cannot be empty.");
    patch.title = input.title.trim();
  }
  if (input.caption !== undefined) {
    patch.caption = input.caption;
  }
  if (input.hashtags !== undefined) {
    patch.hashtags = input.hashtags
      .map((tag) => tag.trim().replace(/^#+/, ""))
      .filter(Boolean)
      .map((tag) => `#${tag}`);
  }
  if (input.content_date !== undefined) {
    patch.content_date = input.content_date;
  }
  if (input.assigned_agent !== undefined) {
    patch.assigned_agent = input.assigned_agent;
  }
  if (input.review_feedback !== undefined) {
    patch.review_feedback = input.review_feedback?.trim() || null;
  }

  const effectiveAction =
    input.action ??
    (input.status === "Approved"
      ? "approve"
      : input.status === "Needs Revision"
        ? "request_revision"
        : input.status === "Rejected"
          ? "reject"
          : input.status === "Published"
            ? "confirm_published"
            : "edit");

  if (effectiveAction === "approve") {
    if (existing.preparation_status && existing.preparation_status !== "ready") {
      throw new ValidationError("Post must pass independent QA (preparation_status = ready) before human approval.");
    }
    patch.status = "Approved";
    patch.reviewed_by = input.reviewerId;
    patch.reviewed_at = nowIso;
  } else if (effectiveAction === "request_revision") {
    if (!input.review_feedback?.trim()) {
      throw new ValidationError("Revision feedback is required when requesting a revision.");
    }
    patch.status = "Needs Revision";
    patch.preparation_status = "needs_revision";
    patch.preparation_version = Number(existing.preparation_version ?? 0) + 1;
    patch.qa_completed_at = null;
    patch.qa_completed_by = null;
    patch.review_feedback = input.review_feedback.trim();
    patch.reviewed_by = input.reviewerId;
    patch.reviewed_at = nowIso;
  } else if (effectiveAction === "reject") {
    patch.status = "Rejected";
    patch.reviewed_by = input.reviewerId;
    patch.reviewed_at = nowIso;
  } else if (effectiveAction === "confirm_published") {
    if (existing.status !== "Approved") {
      throw new ValidationError("Only Approved posts can be marked as Published.");
    }
    const pubUrl = input.published_url?.trim();
    if (!pubUrl || !/^https?:\/\/.+/i.test(pubUrl)) {
      throw new ValidationError("A valid published URL (https://...) is required.");
    }
    if (existing.platform === "Facebook" && !/facebook\.com|fb\.com|fb\.watch/i.test(pubUrl)) {
      throw new ValidationError("Published URL must be a valid Facebook link for Facebook posts.");
    }
    if (existing.platform === "Instagram" && !/instagram\.com|instagr\.am/i.test(pubUrl)) {
      throw new ValidationError("Published URL must be a valid Instagram link for Instagram posts.");
    }
    patch.status = "Published";
    patch.published_url = pubUrl;
    patch.published_at = nowIso;
  }

  const { data, error } = await sb
    .from("social_media_posts")
    .update(patch)
    .eq("id", input.id)
    .select("*")
    .single();

  if (error) throw new AppError("DB_ERROR", error.message, 500);

  // Sync review_decisions if the post is linked to a review batch
  if (
    existing.batch_id &&
    (effectiveAction === "approve" || effectiveAction === "request_revision" || effectiveAction === "reject")
  ) {
    const decision =
      effectiveAction === "approve"
        ? "approved"
        : effectiveAction === "request_revision"
          ? "revision_requested"
          : "rejected";
    await sb.from("review_decisions").upsert(
      {
        batch_id: existing.batch_id,
        content_type: "social_media",
        record_id: input.id,
        decision,
        reviewed_version: Number(existing.preparation_version ?? 0),
        reviewer_id: input.reviewerId,
        reviewer_name: input.reviewerName,
        rejection_reason: decision === "rejected" ? input.review_feedback?.trim() ?? null : null,
        review_notes: input.review_feedback?.trim() ?? null,
        reviewed_at: nowIso
      },
      { onConflict: "batch_id,content_type,record_id" }
    );
  }

  const [resolved] = await resolveSourceReferences([normalizePost(data as Record<string, unknown>)]);
  return resolved!;
}
