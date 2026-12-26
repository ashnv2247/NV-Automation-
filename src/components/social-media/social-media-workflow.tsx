"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Facebook,
  Image as ImageIcon,
  Instagram,
  Maximize2,
  Pencil,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  X
} from "lucide-react";
import {
  NV_FACEBOOK_PAGE_URL,
  SOCIAL_CONTENT_TYPE_META,
  SOCIAL_CONTENT_TYPES,
  type BSeriesAgentCode,
  type SocialMediaPost,
  type SocialMediaWorkflowStage
} from "@/types/social-media";

const STAGE_TABS: Array<{ key: SocialMediaWorkflowStage; label: string }> = [
  { key: "planning", label: "1. Planning" },
  { key: "preparation", label: "2. Preparation" },
  { key: "qa", label: "3. Independent QA" },
  { key: "human_review", label: "4. Human Review" },
  { key: "ready_to_publish", label: "5. Ready to Publish" },
  { key: "published", label: "6. Published" },
  { key: "archive", label: "Rejected / Archive" }
];

function formatSydneyDate(iso: string | null): string {
  if (!iso) return "—";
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

function formatEditorialDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  const dt = new Date(`${dateStr}T00:00:00+11:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Australia/Sydney"
  }).format(dt);
}

export function SocialMediaWorkflowPage() {
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<SocialMediaWorkflowStage>("planning");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [contentTypeFilter, setContentTypeFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState<string>("");
  const [selectedPost, setSelectedPost] = useState<SocialMediaPost | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Planning edit state
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planTitle, setPlanTitle] = useState("");
  const [planDate, setPlanDate] = useState("");
  const [planAgent, setPlanAgent] = useState<BSeriesAgentCode>("B2");

  // Record publication state
  const [publishingPostId, setPublishingPostId] = useState<string | null>(null);
  const [publishedUrlInput, setPublishedUrlInput] = useState("");

  const { data, isLoading, error, refetch, isFetching } = useQuery<{
    posts: SocialMediaPost[];
    counts: {
      total: number;
      stages: Record<SocialMediaWorkflowStage, number>;
    };
  }>({
    queryKey: ["social-media-workflow", stage, platformFilter, contentTypeFilter, searchInput],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("stage", stage);
      if (platformFilter !== "all") params.set("platform", platformFilter);
      if (contentTypeFilter !== "all") params.set("content_type", contentTypeFilter);
      if (searchInput.trim()) params.set("search", searchInput.trim());

      const res = await fetch(`/api/ops/human-review/social-media?${params.toString()}`, {
        cache: "no-store"
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to load social media records.");
      }
      return json.data;
    }
  });

  const patchMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await fetch("/api/ops/human-review/social-media", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Update failed.");
      }
      return json.data as SocialMediaPost;
    },
    onSuccess: (updated) => {
      setToast(`Saved "${updated.title}".`);
      setEditingPlanId(null);
      setPublishingPostId(null);
      setPublishedUrlInput("");
      if (selectedPost?.id === updated.id) setSelectedPost(updated);
      void queryClient.invalidateQueries({ queryKey: ["social-media-workflow"] });
      void queryClient.invalidateQueries({ queryKey: ["human-review-social-media"] });
    },
    onError: (err) => {
      setToast(err instanceof Error ? err.message : "Update failed.");
    }
  });

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setToast(`Copied ${label} to clipboard.`);
    } catch {
      setToast(`Failed to copy ${label}.`);
    }
  }

  const posts = data?.posts ?? [];
  const stageCounts = data?.counts?.stages;

  return (
    <div className="min-h-full rounded-2xl bg-[var(--hr-cream)] p-6 text-[var(--hr-ink)] sm:p-8">
      <div className="mx-auto max-w-[1440px] space-y-6">
        {/* Header */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium tracking-wide text-[var(--hr-muted)]">
              B-Series Automation / Social Media
            </p>
            <h1 className="font-editorial mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
              Social Media
            </h1>
            <p className="mt-1.5 text-sm text-[var(--hr-muted)]">
              Manage social media content from planning to publication.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/human-review?tab=social-media"
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--hr-border)] bg-card px-3.5 text-xs font-medium text-[var(--hr-ink)] hover:bg-[var(--hr-warm)]"
            >
              <ClipboardCheck className="h-3.5 w-3.5 text-[var(--hr-forest)]" />
              <span>Open Human Review</span>
            </Link>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--hr-border)] bg-card px-3.5 text-xs font-medium hover:bg-[var(--hr-warm)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Stage Navigation */}
        <nav
          aria-label="Social Media workflow stages"
          className="flex flex-wrap items-center gap-1.5 border-b border-[var(--hr-border)] pb-3.5"
        >
          {STAGE_TABS.map((t) => {
            const count = stageCounts?.[t.key] ?? 0;
            const active = stage === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setStage(t.key);
                  setSelectedPost(null);
                  setShowHtmlPreview(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--hr-forest)] text-white"
                    : "border border-[var(--hr-border)] bg-card text-[var(--hr-muted)] hover:text-[var(--hr-ink)]"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? "bg-white/20 text-white" : "bg-[var(--hr-warm)] text-[var(--hr-ink)]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--hr-muted)]" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, caption, agent..."
              className="h-9 w-full rounded-[8px] border border-[var(--hr-border)] bg-card pl-8 pr-3 text-xs focus:border-[var(--hr-forest)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by platform"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="h-9 rounded-[8px] border border-[var(--hr-border)] bg-card px-3 text-xs focus:outline-none"
            >
              <option value="all">All platforms</option>
              <option value="Facebook">Facebook</option>
              <option value="Instagram">Instagram</option>
            </select>

            <select
              aria-label="Filter by content type"
              value={contentTypeFilter}
              onChange={(e) => setContentTypeFilter(e.target.value)}
              className="h-9 rounded-[8px] border border-[var(--hr-border)] bg-card px-3 text-xs focus:outline-none"
            >
              <option value="all">All content types</option>
              {SOCIAL_CONTENT_TYPES.map((ct) => (
                <option key={ct.value} value={ct.value}>
                  {ct.label} ({ct.assignedAgent})
                </option>
              ))}
            </select>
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

        {/* Content Area */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-64 animate-pulse rounded-[12px] border border-[var(--hr-border)] bg-card" />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-[12px] border border-rose-200 bg-card p-8 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-[var(--hr-destructive)]" />
            <p className="mt-2 text-sm font-medium text-[var(--hr-destructive)]">
              {error instanceof Error ? error.message : "Failed to load records."}
            </p>
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--hr-border)] bg-card p-12 text-center">
            <Share2 className="mx-auto h-9 w-9 text-[var(--hr-forest)]/60" />
            <h2 className="font-editorial mt-3 text-xl font-semibold">No posts in this stage.</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--hr-muted)]">
              Records appear here automatically as B1–B11 Gemini agents and human reviewers progress posts through Supabase.
            </p>
          </div>
        ) : stage === "planning" ? (
          <div className="overflow-hidden rounded-[12px] border border-[var(--hr-border)] bg-card">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--hr-border)] bg-[var(--hr-warm)]/60 text-[11px] font-semibold uppercase tracking-wide text-[var(--hr-muted)]">
                    <th className="px-4 py-3">Proposed Poster</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Editorial Date</th>
                    <th className="px-4 py-3">Agent</th>
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Sources</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hr-border)]">
                  {posts.map((post) => {
                    const meta = post.content_type ? SOCIAL_CONTENT_TYPE_META[post.content_type] : null;
                    const isEditing = editingPlanId === post.id;
                    return (
                      <tr key={post.id} className="hover:bg-[var(--hr-cream)]/60">
                        <td className="px-4 py-3">
                          {isEditing ? (
                            <input
                              value={planTitle}
                              onChange={(e) => setPlanTitle(e.target.value)}
                              className="h-8 w-full rounded-[6px] border border-[var(--hr-border)] bg-card px-2.5 text-xs"
                            />
                          ) : (
                            <span className="font-medium text-[var(--hr-ink)]">{post.title}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--hr-muted)]">
                          {meta?.label ?? post.content_type ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {isEditing ? (
                            <input
                              type="date"
                              value={planDate}
                              onChange={(e) => setPlanDate(e.target.value)}
                              className="h-8 rounded-[6px] border border-[var(--hr-border)] bg-card px-2 text-xs"
                            />
                          ) : (
                            formatEditorialDate(post.content_date)
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {isEditing ? (
                            <select
                              value={planAgent}
                              onChange={(e) => setPlanAgent(e.target.value as BSeriesAgentCode)}
                              className="h-8 rounded-[6px] border border-[var(--hr-border)] bg-card px-2 text-xs"
                            >
                              {["B2", "B3", "B4", "B5", "B6", "B7", "B8", "B9"].map((code) => (
                                <option key={code} value={code}>
                                  {code}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-[var(--hr-warm)] px-2 py-0.5 font-mono text-[11px]">
                              {post.assigned_agent ?? "—"}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">{post.platform}</td>
                        <td className="px-4 py-3 text-xs tabular-nums">{post.source_records.length}</td>
                        <td className="px-4 py-3 text-xs text-[var(--hr-muted)]">{formatSydneyDate(post.created_at)}</td>
                        <td className="px-4 py-3 text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingPlanId(null)}
                                className="rounded-[6px] border border-[var(--hr-border)] px-2.5 py-1 text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={patchMutation.isPending}
                                onClick={() =>
                                  patchMutation.mutate({
                                    id: post.id,
                                    title: planTitle,
                                    content_date: planDate || null,
                                    assigned_agent: planAgent,
                                    action: "edit"
                                  })
                                }
                                className="rounded-[6px] bg-[var(--hr-forest)] px-2.5 py-1 text-xs font-semibold text-white"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPlanId(post.id);
                                  setPlanTitle(post.title);
                                  setPlanDate(post.content_date ?? "");
                                  setPlanAgent(post.assigned_agent ?? "B2");
                                }}
                                className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--hr-border)] px-2.5 py-1 text-xs hover:bg-[var(--hr-warm)]"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Edit Plan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedPost(post)}
                                className="rounded-[6px] border border-[var(--hr-border)] px-2.5 py-1 text-xs hover:bg-[var(--hr-warm)]"
                              >
                                Inspect
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {posts.map((post) => {
              const meta = post.content_type ? SOCIAL_CONTENT_TYPE_META[post.content_type] : null;
              const previewImg = post.media_urls[0] ?? post.preparation_draft?.poster_urls?.[0] ?? null;

              return (
                <article
                  key={post.id}
                  className="flex flex-col overflow-hidden rounded-[12px] border border-[var(--hr-border)] bg-card"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[var(--hr-border)] px-4 py-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--hr-border)] bg-[var(--hr-warm)] px-2 py-0.5 font-medium">
                          {post.platform === "Instagram" ? (
                            <Instagram className="h-3 w-3" />
                          ) : (
                            <Facebook className="h-3 w-3" />
                          )}
                          <span>{post.platform}</span>
                        </span>
                        {post.assigned_agent && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--hr-border)] px-2 py-0.5 font-mono">
                            <Bot className="h-3 w-3" />
                            {post.assigned_agent}
                          </span>
                        )}
                        {post.preparation_status && (
                          <span className="rounded-full border border-[var(--hr-border)] px-2 py-0.5 capitalize">
                            {post.preparation_status.replaceAll("_", " ")}
                          </span>
                        )}
                        {post.qa_score !== null && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-[var(--hr-success)]">
                            <ShieldCheck className="h-3 w-3" />
                            {post.qa_score}/100
                          </span>
                        )}
                      </div>
                      <h3 className="font-editorial mt-1.5 truncate text-lg font-semibold">{post.title}</h3>
                      <p className="text-[11px] text-[var(--hr-muted)]">
                        {meta?.label ?? "Social Post"} · {formatEditorialDate(post.content_date)} · v
                        {post.preparation_version}
                      </p>
                    </div>
                  </div>

                  {/* Poster Preview */}
                  <div className="group relative flex h-64 items-center justify-center bg-[var(--hr-warm)]">
                    {previewImg ? (
                      <>
                        <img
                          src={previewImg}
                          alt={post.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(previewImg)}
                          className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-[7px] bg-black/65 px-2 py-1 text-[11px] text-white opacity-0 transition group-hover:opacity-100"
                        >
                          <Maximize2 className="h-3 w-3" />
                          <span>Full</span>
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-xs text-[var(--hr-muted)]">
                        <ImageIcon className="h-7 w-7 opacity-40" />
                        <span>Awaiting rendered poster</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-3 p-4 text-xs">
                    <div className="space-y-2">
                      {post.caption && (
                        <p className="line-clamp-3 whitespace-pre-line text-sm text-[var(--hr-ink)]">
                          {post.caption}
                        </p>
                      )}
                      {post.qa_feedback && (
                        <p className="rounded-[8px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/60 p-2">
                          <span className="font-semibold">QA: </span>
                          {post.qa_feedback}
                        </p>
                      )}
                      {post.review_feedback && (
                        <p className="rounded-[8px] border border-amber-200 bg-amber-50/70 p-2 text-amber-900">
                          <span className="font-semibold">Review note: </span>
                          {post.review_feedback}
                        </p>
                      )}
                      {post.published_url && (
                        <a
                          href={post.published_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-medium text-[var(--hr-forest)] hover:underline"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Published link</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {/* Stage-specific actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hr-border)] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPost(post);
                          setShowHtmlPreview(false);
                        }}
                        className="rounded-[7px] border border-[var(--hr-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--hr-warm)]"
                      >
                        Inspect
                      </button>

                      {stage === "ready_to_publish" && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {previewImg && (
                            <a
                              href={previewImg}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--hr-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--hr-warm)]"
                            >
                              <Download className="h-3 w-3" />
                              <span>Poster</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => copyText(post.caption, "caption")}
                            className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--hr-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--hr-warm)]"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Caption</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(post.hashtags.join(" "), "hashtags")}
                            className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--hr-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--hr-warm)]"
                          >
                            <Copy className="h-3 w-3" />
                            <span>Tags</span>
                          </button>
                          <a
                            href={NV_FACEBOOK_PAGE_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-[7px] border border-[var(--hr-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--hr-warm)]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>NV Page</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setPublishingPostId(publishingPostId === post.id ? null : post.id);
                              setPublishedUrlInput(post.published_url ?? "");
                            }}
                            className="inline-flex items-center gap-1 rounded-[7px] bg-[var(--hr-forest)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--hr-forest-hover)]"
                          >
                            <Check className="h-3 w-3" />
                            <span>Record Published</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {publishingPostId === post.id && (
                      <div className="space-y-2 rounded-[8px] border border-[var(--hr-border)] bg-[var(--hr-warm)]/50 p-3">
                        <label className="block text-[11px] font-semibold">
                          Published {post.platform} URL
                        </label>
                        <input
                          type="url"
                          value={publishedUrlInput}
                          onChange={(e) => setPublishedUrlInput(e.target.value)}
                          placeholder={
                            post.platform === "Instagram"
                              ? "https://www.instagram.com/p/..."
                              : "https://www.facebook.com/..."
                          }
                          className="h-8 w-full rounded-[6px] border border-[var(--hr-border)] bg-card px-2.5 text-xs"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPublishingPostId(null)}
                            className="rounded-[6px] border border-[var(--hr-border)] bg-card px-2.5 py-1"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={patchMutation.isPending}
                            onClick={() =>
                              patchMutation.mutate({
                                id: post.id,
                                action: "confirm_published",
                                published_url: publishedUrlInput
                              })
                            }
                            className="rounded-[6px] bg-[var(--hr-forest)] px-3 py-1 font-semibold text-white"
                          >
                            Confirm Published
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Inspection Drawer */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/40"
          onClick={() => setSelectedPost(null)}
        >
          <aside
            className="flex h-full w-full max-w-lg flex-col border-l border-[var(--hr-border)] bg-card shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--hr-border)] px-5 py-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--hr-muted)]">
                  {selectedPost.platform} · {selectedPost.assigned_agent ?? "Legacy"} · v
                  {selectedPost.preparation_version}
                </p>
                <h2 className="font-editorial text-lg font-semibold">{selectedPost.title}</h2>
              </div>
              <button
                type="button"
                aria-label="Close detail panel"
                onClick={() => setSelectedPost(null)}
                className="rounded-[7px] border border-[var(--hr-border)] p-1.5 hover:bg-[var(--hr-warm)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {selectedPost.media_urls[0] && (
                <img
                  src={selectedPost.media_urls[0]}
                  alt={selectedPost.title}
                  referrerPolicy="no-referrer"
                  className="max-h-80 w-full rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)] object-contain"
                />
              )}

              <div>
                <p className="font-semibold uppercase tracking-wide text-[var(--hr-muted)]">Caption</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{selectedPost.caption || "—"}</p>
              </div>

              {selectedPost.hashtags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedPost.hashtags.map((tag, idx) => (
                    <span key={idx} className="rounded bg-[var(--hr-warm)] px-2 py-0.5 font-medium text-[var(--hr-forest)]">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {selectedPost.source_records.length > 0 && (
                <div>
                  <p className="font-semibold uppercase tracking-wide text-[var(--hr-muted)]">
                    Source Records ({selectedPost.source_records.length})
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {selectedPost.source_records.map((ref) => (
                      <li key={`${ref.content_type}:${ref.record_id}`} className="flex items-center justify-between gap-2 rounded border border-[var(--hr-border)] px-2.5 py-1.5">
                        <span>
                          <span className="mr-1.5 font-mono text-[10px] uppercase text-[var(--hr-muted)]">
                            {ref.content_type}
                          </span>
                          {ref.title || ref.record_id}
                        </span>
                        {ref.published_url && (
                          <a
                            href={ref.published_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-[var(--hr-forest)] hover:underline"
                          >
                            Link
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedPost.preparation_draft?.html_content && (
                <div className="space-y-2 border-t border-[var(--hr-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => setShowHtmlPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--hr-border)] px-3 py-1.5 font-medium hover:bg-[var(--hr-warm)]"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>{showHtmlPreview ? "Hide Sandboxed HTML" : "Inspect Sandboxed HTML"}</span>
                  </button>
                  {showHtmlPreview && (
                    <iframe
                      title="Sandboxed poster HTML"
                      sandbox=""
                      srcDoc={String(selectedPost.preparation_draft.html_content)}
                      className="h-80 w-full rounded-[8px] border border-[var(--hr-border)] bg-white"
                    />
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            aria-label="Close full resolution preview"
            onClick={() => setLightboxUrl(null)}
            className="absolute right-5 top-5 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full resolution poster"
            referrerPolicy="no-referrer"
            className="max-h-[90dvh] max-w-[92vw] rounded-[12px] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
