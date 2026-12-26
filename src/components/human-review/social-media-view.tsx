"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Facebook,
  Hash,
  Image as ImageIcon,
  Instagram,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  X,
  XCircle
} from "lucide-react";
import type { SocialMediaPost, SocialMediaStatus } from "@/types/social-media";

const STATUS_STYLES: Record<SocialMediaStatus, string> = {
  "Pending Review": "bg-[var(--hr-warm)] text-[var(--hr-ink)] border-[var(--hr-border)]",
  Approved: "bg-emerald-50 text-[var(--hr-success)] border-emerald-200 dark:bg-emerald-950/40",
  "Needs Revision": "bg-amber-50 text-[var(--hr-warning)] border-amber-200 dark:bg-amber-950/40",
  Rejected: "bg-rose-50 text-[var(--hr-destructive)] border-rose-200 dark:bg-rose-950/40",
  Published: "bg-emerald-100/70 text-[var(--hr-forest)] border-emerald-300 dark:bg-emerald-950/60"
};

function isVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url);
}

function formatSydneyDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Sydney"
  }).format(dt);
}

function MediaCarousel({ urls, title }: { urls: string[]; title: string }) {
  const [index, setIndex] = useState(0);
  if (urls.length === 0) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-[var(--hr-warm)] text-[var(--hr-muted)]">
        <ImageIcon className="h-8 w-8 opacity-40" />
        <span className="text-xs">No media attached</span>
      </div>
    );
  }

  const safeIdx = Math.min(index, urls.length - 1);
  const current = urls[safeIdx] ?? "";

  return (
    <div className="group relative aspect-[4/3] w-full overflow-hidden bg-[var(--hr-warm)]">
      {isVideoUrl(current) ? (
        <video src={current} controls className="h-full w-full object-cover" />
      ) : (
        <img
          src={current}
          alt={`${title} media ${safeIdx + 1}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      )}

      {urls.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous media"
            onClick={() => setIndex((i) => (i - 1 + urls.length) % urls.length)}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white opacity-90 transition hover:bg-black/80"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next media"
            onClick={() => setIndex((i) => (i + 1) % urls.length)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-1.5 text-white opacity-90 transition hover:bg-black/80"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-white">
            {safeIdx + 1} / {urls.length}
          </span>
          <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/45 px-2 py-1">
            {urls.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`View slide ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === safeIdx ? "w-4 bg-white" : "w-1.5 bg-white/55 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function SocialMediaCard({
  post,
  onMutate,
  isSaving
}: {
  post: SocialMediaPost;
  onMutate: (payload: {
    id: string;
    caption?: string;
    hashtags?: string[];
    status?: SocialMediaStatus;
    review_feedback?: string | null;
  }) => Promise<void>;
  isSaving: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [captionDraft, setCaptionDraft] = useState(post.caption);
  const [hashtagsDraft, setHashtagsDraft] = useState(post.hashtags.join(" "));
  const [feedbackMode, setFeedbackMode] = useState<"Needs Revision" | "Rejected" | null>(null);
  const [feedbackDraft, setFeedbackDraft] = useState(post.review_feedback ?? "");

  const isInstagram = post.platform === "Instagram";

  async function handleSaveEdit() {
    const parsedTags = hashtagsDraft
      .split(/[\s,]+/)
      .map((t) => t.trim().replace(/^#+/, ""))
      .filter(Boolean);
    await onMutate({
      id: post.id,
      caption: captionDraft,
      hashtags: parsedTags
    });
    setEditing(false);
  }

  async function handleSubmitFeedback() {
    if (!feedbackMode) return;
    await onMutate({
      id: post.id,
      status: feedbackMode,
      review_feedback: feedbackDraft.trim() || null
    });
    setFeedbackMode(null);
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-[14px] border border-[var(--hr-border)] bg-card transition-shadow hover:shadow-sm">
      {/* Post Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[var(--hr-border)] px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                isInstagram
                  ? "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800 dark:bg-fuchsia-950/40 dark:text-fuchsia-300"
                  : "border-sky-200 bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
              }`}
            >
              {isInstagram ? <Instagram className="h-3 w-3" /> : <Facebook className="h-3 w-3" />}
              <span>{post.platform}</span>
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLES[post.status]}`}
            >
              {post.status}
            </span>
          </div>
          <h3 className="font-editorial mt-2 truncate text-lg font-semibold text-[var(--hr-ink)]">
            {post.title}
          </h3>
          <p className="text-[11px] text-[var(--hr-muted)]">
            Created {formatSydneyDate(post.created_at)}
          </p>
        </div>

        {!editing && (
          <button
            type="button"
            onClick={() => {
              setCaptionDraft(post.caption);
              setHashtagsDraft(post.hashtags.join(" "));
              setEditing(true);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border border-[var(--hr-border)] bg-card px-2.5 py-1.5 text-xs font-medium text-[var(--hr-ink)] hover:bg-[var(--hr-warm)]"
          >
            <Pencil className="h-3 w-3" />
            <span>Edit</span>
          </button>
        )}
      </div>

      {/* Media Preview */}
      <MediaCarousel urls={post.media_urls} title={post.title} />

      {/* Caption & Hashtags */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-5">
        {editing ? (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wide text-[var(--hr-muted)]">
                Caption
              </label>
              <textarea
                rows={4}
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                className="mt-1 w-full rounded-[8px] border border-[var(--hr-border)] bg-card p-3 text-sm leading-relaxed focus:border-[var(--hr-forest)] focus:outline-none"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--hr-muted)]">
                <Hash className="h-3 w-3" />
                <span>Hashtags</span>
              </label>
              <input
                type="text"
                value={hashtagsDraft}
                onChange={(e) => setHashtagsDraft(e.target.value)}
                placeholder="#Sydney #LocalEvents #EasternSuburbs"
                className="mt-1 h-9 w-full rounded-[8px] border border-[var(--hr-border)] bg-card px-3 text-xs focus:border-[var(--hr-forest)] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-[8px] border border-[var(--hr-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--hr-warm)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{isSaving ? "Saving..." : "Save changes"}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--hr-ink)]">
              {post.caption || <span className="italic text-[var(--hr-muted)]">No caption provided.</span>}
            </p>

            {post.hashtags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {post.hashtags.map((tag, idx) => (
                  <span
                    key={`${tag}-${idx}`}
                    className="rounded-md bg-[var(--hr-warm)] px-2 py-0.5 text-xs font-medium text-[var(--hr-forest)]"
                  >
                    {tag.startsWith("#") ? tag : `#${tag}`}
                  </span>
                ))}
              </div>
            )}

            {post.source_url && (
              <a
                href={post.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--hr-forest)] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>View original Neighbourhood Voice link</span>
              </a>
            )}

            {post.review_feedback && (
              <div className="rounded-[8px] border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <span className="font-semibold">Reviewer feedback: </span>
                {post.review_feedback}
              </div>
            )}
          </div>
        )}

        {/* Revision / Reject Feedback Prompt */}
        {feedbackMode && (
          <div className="space-y-2 rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/60 p-3">
            <p className="text-xs font-semibold text-[var(--hr-ink)]">
              {feedbackMode === "Needs Revision"
                ? "Revision notes (optional)"
                : "Rejection reason (optional)"}
            </p>
            <textarea
              rows={2}
              value={feedbackDraft}
              onChange={(e) => setFeedbackDraft(e.target.value)}
              placeholder="Add feedback for the content agent..."
              className="w-full rounded-[8px] border border-[var(--hr-border)] bg-card p-2 text-xs focus:border-[var(--hr-forest)] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackMode(null)}
                className="rounded-[7px] border border-[var(--hr-border)] bg-card px-2.5 py-1 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSubmitFeedback}
                className={`rounded-[7px] px-3 py-1 text-xs font-semibold text-white disabled:opacity-50 ${
                  feedbackMode === "Rejected" ? "bg-[var(--hr-destructive)]" : "bg-[var(--hr-warning)]"
                }`}
              >
                {feedbackMode === "Rejected" ? "Confirm Reject" : "Confirm Revision"}
              </button>
            </div>
          </div>
        )}

        {/* Review Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hr-border)] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => onMutate({ id: post.id, status: "Approved" })}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-3 text-xs font-semibold text-white transition hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Approve</span>
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setFeedbackDraft(post.review_feedback ?? "");
                setFeedbackMode("Needs Revision");
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-amber-300 bg-card px-2.5 text-xs font-medium text-[var(--hr-warning)] transition hover:bg-amber-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Request Revision</span>
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => {
                setFeedbackDraft(post.review_feedback ?? "");
                setFeedbackMode("Rejected");
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-rose-200 bg-card px-2.5 text-xs font-medium text-[var(--hr-destructive)] transition hover:bg-rose-50 disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Reject</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export function SocialMediaReviewView({ batchId }: { batchId?: string }) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);

  const { data, isLoading, error, refetch, isFetching } = useQuery<{
    posts: SocialMediaPost[];
    counts: {
      total: number;
      pending: number;
      approved: number;
      needs_revision: number;
      rejected: number;
      published: number;
    };
  }>({
    queryKey: ["human-review-social-media", batchId ?? "all", statusFilter, platformFilter, searchInput],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (batchId) params.set("batch_id", batchId);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (platformFilter !== "all") params.set("platform", platformFilter);
      if (searchInput.trim()) params.set("search", searchInput.trim());

      const res = await fetch(`/api/ops/human-review/social-media?${params.toString()}`, {
        cache: "no-store"
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to load social media posts.");
      }
      return json.data;
    }
  });

  const mutation = useMutation({
    mutationFn: async (payload: {
      id: string;
      caption?: string;
      hashtags?: string[];
      status?: SocialMediaStatus;
      review_feedback?: string | null;
    }) => {
      const res = await fetch("/api/ops/human-review/social-media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to update social media post.");
      }
      return json.data as SocialMediaPost;
    },
    onSuccess: (updated) => {
      setToast(`Updated "${updated.title}" (${updated.status}).`);
      void queryClient.invalidateQueries({ queryKey: ["human-review-social-media"] });
    },
    onError: (err) => {
      setToast(err instanceof Error ? err.message : "Update failed.");
    }
  });

  const posts = data?.posts ?? [];
  const counts = data?.counts;

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--hr-border)] bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-[var(--hr-ink)]">
            {counts?.total ?? 0} posts
          </span>
          <span className="text-[var(--hr-muted)]">·</span>
          <span className="text-[var(--hr-muted)]">{counts?.pending ?? 0} pending</span>
          <span className="text-[var(--hr-success)]">{counts?.approved ?? 0} approved</span>
          <span className="text-[var(--hr-warning)]">{counts?.needs_revision ?? 0} revision</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--hr-muted)]" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search caption, title, #tag..."
              aria-label="Search social media posts"
              className="h-8 w-full rounded-[8px] border border-[var(--hr-border)] bg-card pl-8 pr-3 text-xs focus:border-[var(--hr-forest)] focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by platform"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="h-8 rounded-[8px] border border-[var(--hr-border)] bg-card px-2.5 text-xs focus:outline-none"
          >
            <option value="all">All platforms</option>
            <option value="Facebook">Facebook</option>
            <option value="Instagram">Instagram</option>
          </select>

          <select
            aria-label="Filter by social media status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-[8px] border border-[var(--hr-border)] bg-card px-2.5 text-xs focus:outline-none"
          >
            <option value="all">All statuses</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Approved">Approved</option>
            <option value="Needs Revision">Needs Revision</option>
            <option value="Rejected">Rejected</option>
            <option value="Published">Published</option>
          </select>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--hr-border)] bg-card px-3 text-xs font-medium hover:bg-[var(--hr-warm)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center justify-between rounded-[10px] border border-[var(--hr-border)] bg-card px-4 py-2.5 text-xs">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* States */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-[440px] animate-pulse rounded-[14px] border border-[var(--hr-border)] bg-card"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-[12px] border border-rose-200 bg-card p-8 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-[var(--hr-destructive)]" />
          <p className="mt-2 text-sm font-medium text-[var(--hr-destructive)]">
            {error instanceof Error ? error.message : "Failed to load social media posts."}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 rounded-[8px] border border-[var(--hr-border)] px-4 py-1.5 text-xs font-medium hover:bg-[var(--hr-warm)]"
          >
            Try again
          </button>
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--hr-border)] bg-card p-12 text-center">
          <Share2 className="mx-auto h-9 w-9 text-[var(--hr-forest)]/60" />
          <h2 className="font-editorial mt-3 text-xl font-semibold">No social media posts yet.</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--hr-muted)]">
            Facebook and Instagram posts inserted into <code className="font-mono text-xs">social_media_posts</code> will appear here for human review.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {posts.map((post) => (
            <SocialMediaCard
              key={post.id}
              post={post}
              isSaving={mutation.isPending}
              onMutate={async (payload) => {
                await mutation.mutateAsync(payload);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
