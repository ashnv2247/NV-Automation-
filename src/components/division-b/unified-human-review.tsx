"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Clock, FileText, ImageOff, Layers, RefreshCw } from "lucide-react";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import {
  DispatchEmptyState,
  DispatchErrorState
} from "@/components/dispatch/shared/DispatchStates";
import { useWorkflowRealtime } from "@/hooks/use-workflow-realtime";
import { hiveHeaders } from "@/lib/hive/assets";
import { DivisionBPendingReviewSection } from "./pending-review-section";
import type {
  HumanReviewOverviewMetrics,
  ReviewBatchSummary
} from "@/types/human-review";

type TabKey = "needs_review" | "needs_attention" | "completed";
type DivisionFilter = "all" | "division_a" | "division_b";

function formatBatchDateParts(iso: string): { day: string; monthYear: string } {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return { day: "—", monthYear: "" };
  const day = dt.toLocaleDateString("en-AU", { day: "2-digit", timeZone: "Australia/Sydney" });
  const monthYear = dt
    .toLocaleDateString("en-AU", { month: "short", year: "numeric", timeZone: "Australia/Sydney" })
    .toUpperCase();
  return { day, monthYear };
}

export function UnifiedHumanReview() {
  const searchParams = useSearchParams();
  const initialDiv = (searchParams.get("division") as DivisionFilter) || "all";
  const [division, setDivision] = useState<DivisionFilter>(
    initialDiv === "division_a" || initialDiv === "division_b" ? initialDiv : "all"
  );
  const [tab, setTab] = useState<TabKey>("needs_review");

  const realtimeKeys = useMemo(() => [["human-review-batches"]], []);
  useWorkflowRealtime(realtimeKeys, 30_000);

  const { data, isLoading, error, refetch, isFetching } = useQuery<{
    batches: ReviewBatchSummary[];
    metrics: HumanReviewOverviewMetrics;
  }>({
    queryKey: ["human-review-batches"],
    queryFn: async () => {
      const res = await fetch("/api/ops/human-review/batches", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Failed to load review batches.");
      }
      return json.data;
    }
  });

  const batches = data?.batches ?? [];

  const needsReviewBatches = batches.filter(
    (b) =>
      b.review_status === "awaiting_review" ||
      b.review_status === "in_review" ||
      b.review_status === "ready_to_publish"
  );
  const needsAttentionBatches = batches.filter(
    (b) => b.review_status === "requires_attention" || b.review_status === "partially_published"
  );
  const completedBatches = batches.filter(
    (b) => b.review_status === "completed" || b.review_status === "archived"
  );

  const visibleBatches =
    tab === "needs_review"
      ? needsReviewBatches
      : tab === "needs_attention"
        ? needsAttentionBatches
        : completedBatches;

  const totalItems = visibleBatches.reduce((sum, b) => sum + b.counts.total, 0);
  const totalReviewed = visibleBatches.reduce((sum, b) => sum + b.counts.reviewed, 0);
  const totalRemaining = visibleBatches.reduce((sum, b) => sum + b.counts.remaining, 0);
  const reviewedPct = totalItems > 0 ? Math.round((totalReviewed / totalItems) * 100) : 0;
  const remainingPct = totalItems > 0 ? Math.max(0, 100 - reviewedPct) : 0;

  return (
    <div className="min-h-full">
      <DispatchHeader variant="compact" image={hiveHeaders.reviewInbox} backgroundPosition="center right" />

      <div className="space-y-6 px-6 py-6 sm:px-8">
        {/* Heading Row */}
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hive-rule)] pb-4">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="hive-mono text-xs font-semibold uppercase tracking-[0.16em] text-[var(--hive-muted)]">
              Human Review
            </span>
            <span className="text-[var(--hive-rule)]">|</span>
            <h1 className="hive-serif text-[32px] font-bold italic tracking-[-0.02em]">
              Review Inbox
            </h1>
            <span className="hive-mono hidden text-[10px] uppercase tracking-[0.14em] text-[var(--hive-muted)] md:inline">
              Editorial review &amp; quality checks
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Filter by division"
              className="inline-flex rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] p-0.5"
            >
              {(
                [
                  { value: "all", label: "All" },
                  { value: "division_a", label: "Website" },
                  { value: "division_b", label: "Social Media" }
                ] as const
              ).map((d) => (
                <button
                  key={d.value}
                  type="button"
                  role="tab"
                  aria-selected={division === d.value}
                  onClick={() => setDivision(d.value)}
                  className={`rounded-[3px] px-3 py-1 text-xs font-semibold transition ${
                    division === d.value
                      ? "bg-[var(--hive-ink)] text-[#F6F0E5]"
                      : "text-[var(--hive-muted)] hover:text-[var(--hive-text)]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="hive-btn-paper !min-h-[34px] !px-3 !text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Division B Queue (shown when All or Social Media selected) */}
        {(division === "all" || division === "division_b") && (
          <section aria-label="Division B pending reviews" className="space-y-3">
            {division === "all" && (
              <p className="hive-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--hive-muted)]">
                Social Media &amp; Newsletters (Division B)
              </p>
            )}
            <DivisionBPendingReviewSection />
          </section>
        )}

        {/* Division A Editorial Batches */}
        {(division === "all" || division === "division_a") && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-9">
              {/* Status Tabs */}
              <div className="flex flex-wrap gap-1 border-b border-[var(--hive-rule)]">
                {(
                  [
                    { key: "needs_review", label: `Needs review (${needsReviewBatches.length})` },
                    { key: "needs_attention", label: `Needs attention (${needsAttentionBatches.length})` },
                    { key: "completed", label: `Completed (${completedBatches.length})` }
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={`rounded-t-[4px] border border-b-0 px-4 py-2 text-xs font-semibold transition ${
                      tab === t.key
                        ? "border-[#C89632] bg-[var(--hive-amber)] text-[#1D170E]"
                        : "border-[var(--hive-rule-soft)] bg-[#E3DAC6] text-[var(--hive-muted)] hover:text-[var(--hive-text)]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {error && (
                <DispatchErrorState
                  message={error instanceof Error ? error.message : "Could not load batches."}
                  onRetry={() => void refetch()}
                />
              )}

              {isLoading ? (
                <div className="space-y-4">
                  {[0, 1].map((i) => (
                    <div key={i} className="hive-card h-44 animate-pulse" />
                  ))}
                </div>
              ) : visibleBatches.length === 0 ? (
                <DispatchEmptyState
                  showTray
                  title="No batches in this view"
                  description="Switch tabs above to inspect completed or attention-needed editorial batches."
                />
              ) : (
                <div className="space-y-4">
                  {visibleBatches.map((batch) => {
                    const dp = formatBatchDateParts(batch.created_at);
                    const pct =
                      batch.counts.total > 0
                        ? Math.round((batch.counts.reviewed / batch.counts.total) * 100)
                        : 0;
                    return (
                      <article
                        key={batch.id}
                        className="hive-card overflow-hidden p-4 sm:p-5"
                      >
                        <div className="flex flex-wrap items-center gap-4">
                          <div className="w-16 shrink-0 border-r border-[var(--hive-rule-soft)] pr-3 text-center">
                            <span className="hive-mono block text-xl font-bold leading-none text-[var(--hive-text)]">
                              {dp.day}
                            </span>
                            <span className="hive-mono mt-1 block text-[10px] tracking-wider text-[var(--hive-muted)]">
                              {dp.monthYear}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <h2 className="hive-serif truncate text-lg font-bold text-[var(--hive-text)]">
                              {batch.name}
                            </h2>
                            <p className="mt-0.5 text-xs text-[var(--hive-muted)]">
                              {batch.counts.total} items · {batch.counts.published} published
                              {batch.counts.failed > 0 ? ` · ${batch.counts.failed} publish issue(s)` : ""}
                            </p>
                          </div>

                          <div className="w-full sm:w-44">
                            <div className="hive-mono mb-1 flex justify-between text-[10px] text-[var(--hive-muted)]">
                              <span>{batch.counts.reviewed} / {batch.counts.total} reviewed</span>
                              <span>{pct}%</span>
                            </div>
                            <div className="hive-progress">
                              <span style={{ width: `${pct}%` }} />
                            </div>
                          </div>

                          <Link
                            href={`/human-review/${batch.id}`}
                            className={batch.counts.remaining > 0 ? "hive-btn-amber" : "hive-btn-olive"}
                          >
                            <span>{batch.counts.remaining > 0 ? "Review batch" : "View batch"}</span>
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </div>

                        {/* Image Contact Sheet */}
                        {batch.preview_images.length > 0 ? (
                          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            {batch.preview_images.slice(0, 4).map((url, idx) => (
                              <div
                                key={`${batch.id}-img-${idx}`}
                                className="aspect-[16/9] overflow-hidden rounded-[2px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-deep)]"
                              >
                                <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="mt-3 flex items-center gap-2 text-xs text-[var(--hive-muted)]">
                            <ImageOff className="h-3.5 w-3.5 opacity-60" />
                            <span>No preview imagery available for this batch.</span>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Review Summary Ledger */}
            <aside className="space-y-4 lg:col-span-3">
              <div className="hive-card p-5 space-y-4">
                <p className="hive-mono border-b border-[var(--hive-rule-soft)] pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--hive-muted)]">
                  Review Summary
                </p>

                <dl className="space-y-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-xs text-[var(--hive-muted)]">
                      <Layers className="h-4 w-4" /> Batches shown
                    </dt>
                    <dd className="hive-mono text-xl font-bold">{visibleBatches.length}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--hive-rule-soft)] pt-3">
                    <dt className="flex items-center gap-2 text-xs text-[var(--hive-muted)]">
                      <FileText className="h-4 w-4" /> Total items
                    </dt>
                    <dd className="hive-mono text-xl font-bold">{totalItems}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--hive-rule-soft)] pt-3">
                    <dt className="flex items-center gap-2 text-xs text-[var(--hive-muted)]">
                      <CheckCircle2 className="h-4 w-4 text-[var(--hive-olive)]" /> Reviewed
                    </dt>
                    <dd className="hive-mono text-right">
                      <strong className="text-xl font-bold">{totalReviewed}</strong>
                      <span className="ml-2 text-[11px] text-[var(--hive-muted)]">{reviewedPct}%</span>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--hive-rule-soft)] pt-3">
                    <dt className="flex items-center gap-2 text-xs text-[var(--hive-muted)]">
                      <Clock className="h-4 w-4 text-[#B48323]" /> Remaining
                    </dt>
                    <dd className="hive-mono text-right">
                      <strong className="text-xl font-bold">{totalRemaining}</strong>
                      <span className="ml-2 text-[11px] text-[var(--hive-muted)]">{remainingPct}%</span>
                    </dd>
                  </div>
                </dl>

                {needsReviewBatches[0] && (
                  <div className="rounded-[4px] border border-[var(--hive-rule-soft)] bg-[#EDE6D8] p-3 text-xs">
                    <p className="font-bold text-[var(--hive-text)]">Focus today</p>
                    <p className="mt-1 text-[var(--hive-muted)]">
                      Start with <strong>{needsReviewBatches[0].name}</strong> ({needsReviewBatches[0].counts.remaining} remaining).
                    </p>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
