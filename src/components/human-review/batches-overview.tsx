"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  FolderPlus,
  Layers,
  RefreshCw,
  Search,
  Share2,
  Sparkles
} from "lucide-react";
import { SocialMediaReviewView } from "./social-media-view";
import type {
  BatchReviewStatus,
  HumanReviewOverviewMetrics,
  ReviewBatchSummary
} from "@/types/human-review";

const STATUS_TABS: Array<{ value: string; label: string }> = [
  { value: "all", label: "All batches" },
  { value: "awaiting_review", label: "Awaiting review" },
  { value: "in_review", label: "In progress" },
  { value: "ready_to_publish", label: "Ready to publish" },
  { value: "partially_published", label: "Partially published" },
  { value: "requires_attention", label: "Requires attention" },
  { value: "completed", label: "Completed" }
];

function primaryCtaLabel(status: BatchReviewStatus): string {
  switch (status) {
    case "awaiting_review":
      return "Start review";
    case "in_review":
      return "Continue review";
    case "ready_to_publish":
    case "partially_published":
    case "publishing":
      return "Review publishing";
    case "requires_attention":
      return "Resolve issues";
    case "completed":
    case "archived":
      return "View results";
  }
}

function statusLabel(status: BatchReviewStatus): string {
  return status.replaceAll("_", " ");
}

function formatAuDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Australia/Sydney"
  });
}

export function HumanReviewOverview() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<"batches" | "social-media">(
    searchParams.get("tab") === "social-media" ? "social-media" : "batches"
  );
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "all");
  const [batchType, setBatchType] = useState(searchParams.get("batch_type") || "all");
  const [sort, setSort] = useState<"newest" | "oldest" | "awaiting" | "updated">(
    (searchParams.get("sort") as "newest" | "oldest" | "awaiting" | "updated") || "newest"
  );
  const [searchInput, setSearchInput] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchInput);
  const [syncBusy, setSyncBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 280);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (activeTab === "social-media") params.set("tab", "social-media");
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (batchType !== "all") params.set("batch_type", batchType);
    if (sort !== "newest") params.set("sort", sort);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    const qs = params.toString();
    router.replace(qs ? `/human-review?${qs}` : "/human-review", { scroll: false });
  }, [activeTab, statusFilter, batchType, sort, debouncedSearch, router]);

  const { data, isLoading, error, refetch, isFetching } = useQuery<{
    batches: ReviewBatchSummary[];
    metrics: HumanReviewOverviewMetrics;
  }>({
    queryKey: ["human-review-batches", statusFilter, batchType, sort, debouncedSearch],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (batchType !== "all") params.set("batch_type", batchType);
      if (sort !== "newest") params.set("sort", sort);
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      const res = await fetch(`/api/ops/human-review/batches?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to load review batches");
      }
      return json.data;
    }
  });

  async function handleCreateBatchFromUnbatched(type: "daily_content" | "magazine") {
    setSyncBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ops/human-review/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batch_type: type })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner(json.error?.message || "Failed to create review batch.");
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["human-review-batches"] });
      if (json.data.assigned_count > 0) {
        router.push(`/human-review/${json.data.batch_id}`);
      } else {
        setBanner(`Batch "${json.data.batch_name}" is ready (0 new unbatched items found).`);
      }
    } finally {
      setSyncBusy(false);
    }
  }

  const metrics = data?.metrics;
  const batches = data?.batches ?? [];

  return (
    <div className="min-h-full rounded-2xl bg-[var(--hr-cream)] p-6 text-[var(--hr-ink)] sm:p-8 lg:p-10">
      <div className="mx-auto max-w-[1440px] space-y-7">
        {/* Header */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium tracking-wide text-[var(--hr-muted)]">
              Content Operations / Human Review
            </p>
            <h1 className="font-editorial mt-1.5 text-3xl font-semibold tracking-tight sm:text-4xl">
              Human Review
            </h1>
            <p className="mt-1.5 text-sm text-[var(--hr-muted)]">
              Review AI-prepared neighbourhood content before it goes live on Neighbourhood Voice.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[230px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--hr-muted)]" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search batches, suburbs, titles..."
                aria-label="Search review batches"
                className="h-9 w-full rounded-[8px] border border-[var(--hr-border)] bg-card pl-9 pr-3 text-sm placeholder:text-[var(--hr-muted)] focus:border-[var(--hr-forest)] focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--hr-border)] bg-card px-3.5 text-xs font-medium text-[var(--hr-ink)] transition-colors hover:bg-[var(--hr-warm)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            {(metrics?.unbatched_count ?? 0) > 0 && (
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => handleCreateBatchFromUnbatched("daily_content")}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>{syncBusy ? "Grouping..." : `Batch ${metrics?.unbatched_count} Unbatched`}</span>
              </button>
            )}
          </div>
        </header>

        {/* Compact Summary Metrics */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <button
            type="button"
            onClick={() => setStatusFilter("awaiting_review")}
            className="flex items-center gap-3.5 rounded-[12px] border border-[var(--hr-border)] bg-card px-4 py-3.5 text-left transition-colors hover:border-[var(--hr-forest)]/40"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[var(--hr-warm)] text-[var(--hr-forest)]">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-semibold tabular-nums">
                {metrics?.batches_awaiting_review ?? 0}
              </p>
              <p className="text-xs text-[var(--hr-muted)]">Batches awaiting review</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className="flex items-center gap-3.5 rounded-[12px] border border-[var(--hr-border)] bg-card px-4 py-3.5 text-left transition-colors hover:border-[var(--hr-forest)]/40"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[var(--hr-warm)] text-[var(--hr-forest)]">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-semibold tabular-nums">
                {metrics?.items_awaiting_review ?? 0}
              </p>
              <p className="text-xs text-[var(--hr-muted)]">Items awaiting review</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("completed")}
            className="flex items-center gap-3.5 rounded-[12px] border border-[var(--hr-border)] bg-card px-4 py-3.5 text-left transition-colors hover:border-[var(--hr-forest)]/40"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-emerald-50 text-[var(--hr-success)] dark:bg-emerald-950/50">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-semibold tabular-nums">
                {metrics?.published_this_month ?? 0}
              </p>
              <p className="text-xs text-[var(--hr-muted)]">Published this month</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setBatchType("magazine")}
            className="flex items-center gap-3.5 rounded-[12px] border border-[var(--hr-border)] bg-card px-4 py-3.5 text-left transition-colors hover:border-[var(--hr-forest)]/40"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[var(--hr-warm)] text-[var(--hr-forest)]">
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold">
                {metrics?.next_magazine_edition ?? "None queued"}
              </p>
              <p className="text-xs text-[var(--hr-muted)]">Next magazine edition</p>
            </div>
          </button>
        </section>

        {banner && (
          <div className="rounded-[10px] border border-[var(--hr-border)] bg-card px-4 py-2.5 text-xs">
            {banner}
          </div>
        )}

        {/* Primary Section Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--hr-border)] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("batches")}
            className={`inline-flex items-center gap-2 rounded-[9px] px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "batches"
                ? "bg-[var(--hr-forest)] text-white"
                : "border border-[var(--hr-border)] bg-card text-[var(--hr-muted)] hover:text-[var(--hr-ink)]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Content Batches</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("social-media")}
            className={`inline-flex items-center gap-2 rounded-[9px] px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "social-media"
                ? "bg-[var(--hr-forest)] text-white"
                : "border border-[var(--hr-border)] bg-card text-[var(--hr-muted)] hover:text-[var(--hr-ink)]"
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Social Media</span>
          </button>
        </div>

        {activeTab === "social-media" ? (
          <SocialMediaReviewView humanReviewOnly />
        ) : (
          <>
            {/* Filter & Sort Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hr-border)] pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === tab.value
                    ? "bg-[var(--hr-forest)] text-white"
                    : "text-[var(--hr-muted)] hover:bg-[var(--hr-warm)] hover:text-[var(--hr-ink)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by batch type"
              value={batchType}
              onChange={(e) => setBatchType(e.target.value)}
              className="h-9 rounded-[8px] border border-[var(--hr-border)] bg-card px-3 text-xs font-medium focus:outline-none"
            >
              <option value="all">All batch types</option>
              <option value="daily_content">Daily content</option>
              <option value="magazine">Magazine editions</option>
              <option value="social_media">Social media</option>
            </select>

            <select
              aria-label="Sort batches"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              className="h-9 rounded-[8px] border border-[var(--hr-border)] bg-card px-3 text-xs font-medium focus:outline-none"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="awaiting">Most items awaiting</option>
              <option value="updated">Recently updated</option>
            </select>
          </div>
        </section>

        {/* Batch Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-[12px] border border-[var(--hr-border)] bg-card p-5"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-[12px] border border-rose-200 bg-card p-8 text-center">
            <p className="text-sm font-medium text-[var(--hr-destructive)]">
              {error instanceof Error ? error.message : "Failed to load review batches."}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-3 rounded-[8px] border border-[var(--hr-border)] px-4 py-2 text-xs font-medium hover:bg-[var(--hr-warm)]"
            >
              Try again
            </button>
          </div>
        ) : batches.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--hr-border)] bg-card p-12 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-[var(--hr-forest)]/70" />
            <h2 className="font-editorial mt-3 text-xl font-semibold">You&apos;re all caught up.</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--hr-muted)]">
              New content will appear here after independent quality assurance is completed, or you can group existing unbatched records into a review batch.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => refetch()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--hr-border)] px-4 text-xs font-medium hover:bg-[var(--hr-warm)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
              {(metrics?.unbatched_count ?? 0) > 0 && (
                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={() => handleCreateBatchFromUnbatched("daily_content")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-4 text-xs font-semibold text-white hover:bg-[var(--hr-forest-hover)]"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Create Batch from {metrics?.unbatched_count} Unbatched Records</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {batches.map((batch) => {
              const isDone = batch.review_status === "completed" || batch.review_status === "archived";
              const pct =
                batch.counts.total > 0
                  ? Math.round((batch.counts.reviewed / batch.counts.total) * 100)
                  : 0;
              const breakdown = [
                batch.counts.events > 0 ? `${batch.counts.events} events` : null,
                batch.counts.businesses > 0 ? `${batch.counts.businesses} businesses` : null,
                batch.counts.offers > 0 ? `${batch.counts.offers} offers` : null,
                batch.counts.magazines > 0 ? `${batch.counts.magazines} magazines` : null
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <Link
                  key={batch.id}
                  href={`/human-review/${batch.id}`}
                  className={`group flex flex-col overflow-hidden rounded-[12px] border border-[var(--hr-border)] bg-card transition-all duration-150 hover:-translate-y-0.5 hover:border-[var(--hr-forest)]/45 hover:shadow-sm ${
                    isDone ? "opacity-80" : ""
                  }`}
                >
                  {/* 3-image collage */}
                  <div className="grid h-36 grid-cols-3 gap-0.5 bg-[var(--hr-warm)]">
                    {[0, 1, 2].map((idx) => {
                      const src = batch.preview_images[idx];
                      return src ? (
                        <img
                          key={idx}
                          src={src}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          key={idx}
                          className="flex h-full w-full items-center justify-center bg-[var(--hr-warm)] text-[var(--hr-muted)]/40"
                        >
                          <Calendar className="h-5 w-5" />
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wider text-[var(--hr-muted)]">
                        <span>{batch.batch_type === "magazine" ? "Magazine Edition" : "Daily Content"}</span>
                        <span className="capitalize">{statusLabel(batch.review_status)}</span>
                      </div>

                      <h2 className="font-editorial mt-1.5 line-clamp-2 text-xl font-semibold leading-snug text-[var(--hr-ink)] group-hover:text-[var(--hr-forest)]">
                        {batch.name}
                      </h2>

                      <p className="mt-1 text-xs text-[var(--hr-muted)]">
                        {formatAuDate(batch.created_at)}
                        {batch.geographic_scope ? ` · ${batch.geographic_scope}` : ""}
                      </p>

                      <p className="mt-3 text-xs font-medium text-[var(--hr-ink)]">
                        {batch.counts.total} items{breakdown ? ` · ${breakdown}` : ""}
                      </p>
                    </div>

                    <div className="mt-4 space-y-3 border-t border-[var(--hr-border)] pt-3.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="text-[var(--hr-muted)]">
                            {batch.counts.reviewed} of {batch.counts.total} reviewed
                          </span>
                          <span className="font-medium">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--hr-warm)]">
                          <div
                            className="h-full rounded-full bg-[var(--hr-forest)] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--hr-muted)] tabular-nums">
                          {batch.counts.approved} approved · {batch.counts.published} published
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--hr-forest)]">
                          <span>{primaryCtaLabel(batch.review_status)}</span>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
