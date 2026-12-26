import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, NotFoundError } from "@/lib/errors";
import type { SocialMediaPlatform, SocialMediaPost, SocialMediaStatus } from "@/types/social-media";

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
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  };
}

export async function listSocialMediaPosts(filters?: {
  status?: string;
  platform?: string;
  batchId?: string;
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
  };
}> {
  const sb = getSupabaseAdmin();
  let query = sb
    .from("social_media_posts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (filters?.batchId) {
    query = query.eq("batch_id", filters.batchId);
  }

  const { data, error } = await query;
  if (error) throw new AppError("DB_ERROR", error.message, 500);

  const allPosts = ((data ?? []) as Array<Record<string, unknown>>).map(normalizePost);

  const counts = {
    total: allPosts.length,
    pending: allPosts.filter((p) => p.status === "Pending Review").length,
    approved: allPosts.filter((p) => p.status === "Approved").length,
    needs_revision: allPosts.filter((p) => p.status === "Needs Revision").length,
    rejected: allPosts.filter((p) => p.status === "Rejected").length,
    published: allPosts.filter((p) => p.status === "Published").length
  };

  let posts = allPosts;
  if (filters?.status && filters.status !== "all") {
    posts = posts.filter((p) => p.status === filters.status);
  }
  if (filters?.platform && filters.platform !== "all") {
    posts = posts.filter((p) => p.platform === filters.platform);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    posts = posts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.hashtags.some((h) => h.toLowerCase().includes(q))
    );
  }

  return { posts, counts };
}

export async function updateSocialMediaPost(input: {
  id: string;
  caption?: string;
  hashtags?: string[];
  status?: SocialMediaStatus;
  review_feedback?: string | null;
  reviewerId: string;
}): Promise<SocialMediaPost> {
  const sb = getSupabaseAdmin();
  const patch: Record<string, unknown> = {};

  if (input.caption !== undefined) {
    patch.caption = input.caption;
  }
  if (input.hashtags !== undefined) {
    patch.hashtags = input.hashtags
      .map((tag) => tag.trim().replace(/^#+/, ""))
      .filter(Boolean)
      .map((tag) => `#${tag}`);
  }
  if (input.review_feedback !== undefined) {
    patch.review_feedback = input.review_feedback?.trim() || null;
  }
  if (input.status !== undefined) {
    patch.status = input.status;
    patch.reviewed_by = input.reviewerId;
    patch.reviewed_at = new Date().toISOString();
  }

  const { data, error } = await sb
    .from("social_media_posts")
    .update(patch)
    .eq("id", input.id)
    .select("*")
    .maybeSingle();

  if (error) throw new AppError("DB_ERROR", error.message, 500);
  if (!data) throw new NotFoundError("Social media post not found.");

  return normalizePost(data as Record<string, unknown>);
}
