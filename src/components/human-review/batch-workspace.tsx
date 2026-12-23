"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Globe,
  Info,
  RefreshCw,
  RotateCcw,
  Search,
  X,
  XCircle
} from "lucide-react";
import { ContentCard } from "./content-card";
import { ContentInspectionPanel } from "./inspection-panel";
import {
  BatchCompletionSummary,
  PublishConfirmationDialog,
  PublishResultRow,
  RejectDialog,
  RevisionDialog
} from "./batch-dialogs";
import type {
  HumanReviewItem,
  ReviewBatchSummary,
  ReviewContentType,
  ReviewDecisionType
} from "@/types/human-review";

function itemKey(item: Pick<HumanReviewItem, "content_type" | "id">): string {
  return `${item.content_type}:${item.id}`;
}

export function BatchWorkspace({ batchId }: { batchId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [categoryTab, setCategoryTab] = useState<string>(searchParams.get("category") || "all");
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get("filter") || "all");
  const [suburbFilter, setSuburbFilter] = useState<string>("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [inspectedKey, setInspectedKey] = useState<string | null>(null);
  const [panelDefaultTab, setPanelDefaultTab] = useState<"overview" | "content">("overview");
  const [detailsOpen, setDetailsOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Dialogs
  const [rejectTargets, setRejectTargets] = useState<HumanReviewItem[] | null>(null);
  const [revisionTargets, setRevisionTargets] = useState<HumanReviewItem[] | null>(null);
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [publishResults, setPublishResults] = useState<PublishResultRow[] | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 260);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (categoryTab !== "all") params.set("category", categoryTab);
    if (statusFilter !== "all") params.set("filter", statusFilter);
    const qs = params.toString();
    router.replace(qs ? `/human-review/${batchId}?${qs}` : `/human-review/${batchId}`, { scroll: false });
  }, [categoryTab, statusFilter, batchId, router]);

  const { data, isLoading, error, refetch, isFetching } = useQuery<{
    batch: ReviewBatchSummary;
    items: HumanReviewItem[];
  }>({
    queryKey: ["human-review-batch", batchId],
    queryFn: async () => {
      const res = await fetch(`/api/ops/human-review/batches/${batchId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "This review batch could not be found.");
      }
      return json.data;
    }
  });

  const allItems = data?.items ?? [];
  const batch = data?.batch;

  const suburbs = useMemo(() => {
    const set = new Set<string>();
    for (const i of allItems) {
      if (i.suburb) set.add(i.suburb);
    }
    return [...set].sort();
  }, [allItems]);

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (categoryTab !== "all" && item.content_type !== categoryTab) return false;
      if (suburbFilter && item.suburb !== suburbFilter) return false;

      if (statusFilter === "awaiting") {
        if (item.decision?.decision === "approved" || item.decision?.decision === "rejected" || item.is_published) {
          return false;
        }
      } else if (statusFilter === "approved") {
        if (item.decision?.decision !== "approved" || item.is_published) return false;
      } else if (statusFilter === "rejected") {
        if (item.decision?.decision !== "rejected" && item.status !== "rejected") return false;
      } else if (statusFilter === "revision") {
        if (item.decision?.decision !== "revision_requested") return false;
      } else if (statusFilter === "published") {
        if (!item.is_published) return false;
      } else if (statusFilter === "failed") {
        if (!item.last_publish_error) return false;
      }

      if (debouncedSearch.trim()) {
        const q = debouncedSearch.trim().toLowerCase();
        const hay = [item.title, item.suburb, item.category, item.description, item.id]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, categoryTab, suburbFilter, statusFilter, debouncedSearch]);

  const inspectedIndex = useMemo(
    () => (inspectedKey ? filteredItems.findIndex((i) => itemKey(i) === inspectedKey) : -1),
    [filteredItems, inspectedKey]
  );
  const inspectedItem = inspectedIndex >= 0 ? filteredItems[inspectedIndex]! : null;

  const refreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["human-review-batch", batchId] }),
      queryClient.invalidateQueries({ queryKey: ["human-review-batches"] })
    ]);
  }, [queryClient, batchId]);

  const submitDecision = useCallback(
    async (
      targets: HumanReviewItem[],
      decision: ReviewDecisionType,
      options?: { rejectionReason?: string; reviewNotes?: string; advanceNext?: boolean }
    ) => {
      if (targets.length === 0) return;
      setBusy(true);
      setToast(null);
      try {
        const res = await fetch("/api/ops/human-review/decisions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batch_id: batchId,
            items: targets.map((t) => ({ content_type: t.content_type, record_id: t.id })),
            decision,
            rejection_reason: options?.rejectionReason,
            review_notes: options?.reviewNotes
          })
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setToast(json.error?.message || "Failed to record decision.");
          return;
        }
        await refreshAll();
        setToast(
          `Saved "${decision.replaceAll("_", " ")}" for ${json.data.succeeded_count} item(s).`
        );
        if (options?.advanceNext && inspectedIndex >= 0 && inspectedIndex + 1 < filteredItems.length) {
          setInspectedKey(itemKey(filteredItems[inspectedIndex + 1]!));
        }
      } finally {
        setBusy(false);
      }
    },
    [batchId, refreshAll, inspectedIndex, filteredItems]
  );

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (isTyping) return;

      if (e.key === "Escape") {
        setInspectedKey(null);
        return;
      }
      if (filteredItems.length === 0) return;

      if (e.key.toLowerCase() === "j") {
        const nextIdx = Math.min(filteredItems.length - 1, inspectedIndex + 1);
        setInspectedKey(itemKey(filteredItems[nextIdx]!));
      } else if (e.key.toLowerCase() === "k") {
        const prevIdx = Math.max(0, inspectedIndex <= 0 ? 0 : inspectedIndex - 1);
        setInspectedKey(itemKey(filteredItems[prevIdx]!));
      } else if (e.key.toLowerCase() === "a" && inspectedItem) {
        submitDecision([inspectedItem], "approved", { advanceNext: true });
      } else if (e.key.toLowerCase() === "e" && inspectedItem) {
        setPanelDefaultTab("content");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filteredItems, inspectedIndex, inspectedItem, submitDecision]);

  const selectedItems = useMemo(
    () => allItems.filter((i) => selectedKeys.has(itemKey(i))),
    [allItems, selectedKeys]
  );

  const approvedReadyItems = useMemo(
    () => allItems.filter((i) => i.eligibility.eligible_to_publish),
    [allItems]
  );

  const excludedPublishItems = useMemo(
    () =>
      allItems.filter(
        (i) => i.decision?.decision === "approved" && !i.is_published && !i.eligibility.eligible_to_publish
      ),
    [allItems]
  );

  const publishTargets = useMemo(() => {
    const selectedEligible = selectedItems.filter((i) => i.eligibility.eligible_to_publish);
    return selectedEligible.length > 0 ? selectedEligible : approvedReadyItems;
  }, [selectedItems, approvedReadyItems]);

  async function executeBatchPublish(finalItems: HumanReviewItem[]) {
    setBusy(true);
    setToast(null);
    try {
      const res = await fetch("/api/ops/human-review/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch_id: batchId,
          items: finalItems.map((i) => ({ content_type: i.content_type, record_id: i.id }))
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setToast(json.error?.message || "Batch publishing failed.");
        return;
      }
      setPublishDialogOpen(false);
      setPublishResults(json.data.results);
      setSelectedKeys(new Set());
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-full bg-[var(--hr-cream)] p-6 sm:p-8">
        <div className="space-y-4">
          <div className="h-12 w-72 animate-pulse rounded-lg bg-[var(--hr-warm)]" />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-72 animate-pulse rounded-[12px] bg-card" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !batch) {
    return (
      <div className="min-h-full bg-[var(--hr-cream)] p-8">
        <div className="mx-auto max-w-lg rounded-[12px] border border-[var(--hr-border)] bg-card p-8 text-center">
          <h1 className="font-editorial text-2xl font-semibold">This review batch could not be found.</h1>
          <p className="mt-2 text-sm text-[var(--hr-muted)]">
            {error instanceof Error ? error.message : "It may have been removed or you may not have access."}
          </p>
          <Link
            href="/human-review"
            className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-4 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Return to all batches</span>
          </Link>
        </div>
      </div>
    );
  }

  const categoryTabs: Array<{ key: "all" | ReviewContentType; label: string; count: number }> = [
    { key: "all", label: "All", count: batch.counts.total },
    ...(batch.counts.events > 0 ? [{ key: "event" as const, label: "Events", count: batch.counts.events }] : []),
    ...(batch.counts.businesses > 0
      ? [{ key: "business" as const, label: "Businesses", count: batch.counts.businesses }]
      : []),
    ...(batch.counts.offers > 0 ? [{ key: "offer" as const, label: "Offers", count: batch.counts.offers }] : []),
    ...(batch.counts.magazines > 0
      ? [{ key: "magazine" as const, label: "Magazines", count: batch.counts.magazines }]
      : [])
  ];

  const totalSafe = Math.max(1, batch.counts.total);
  const approvedPct = Math.round((batch.counts.approved / totalSafe) * 100);
  const revisionPct = Math.round((batch.counts.revision_requested / totalSafe) * 100);
  const rejectedPct = Math.round((batch.counts.rejected / totalSafe) * 100);

  return (
    <div className="flex h-[calc(100dvh-76px)] overflow-hidden rounded-2xl bg-[var(--hr-cream)] text-[var(--hr-ink)]">
      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto overscroll-contain p-6 sm:p-8">
          <div className="space-y-5">
            {/* Workspace Header */}
            <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-1.5">
                <Link
                  href="/human-review"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--hr-muted)] hover:text-[var(--hr-forest)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to all batches</span>
                </Link>

                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-editorial text-2xl font-semibold tracking-tight sm:text-3xl">
                    {batch.name}
                  </h1>
                  {batch.qa_completed_at && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--hr-success)] dark:bg-emerald-950/40">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>QA Completed</span>
                    </span>
                  )}
                </div>

                <p className="text-xs text-[var(--hr-muted)]">
                  {batch.counts.total} items · {batch.counts.events} events · {batch.counts.businesses} businesses ·{" "}
                  {batch.counts.offers} offers
                  {batch.counts.magazines > 0 ? ` · ${batch.counts.magazines} magazines` : ""}
                  {batch.geographic_scope ? ` · ${batch.geographic_scope}` : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailsOpen((v) => !v)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--hr-border)] bg-card px-3 text-xs font-medium hover:bg-[var(--hr-warm)]"
                >
                  <Info className="h-3.5 w-3.5" />
                  <span>Batch Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => refetch()}
                  disabled={isFetching}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--hr-border)] bg-card px-3 text-xs font-medium hover:bg-[var(--hr-warm)]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </header>

            {detailsOpen && (
              <div className="grid grid-cols-2 gap-3 rounded-[12px] border border-[var(--hr-border)] bg-card p-4 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[var(--hr-muted)]">Batch ID</span>
                  <p className="mt-0.5 font-mono text-[11px]">{batch.id}</p>
                </div>
                <div>
                  <span className="text-[var(--hr-muted)]">Created By</span>
                  <p className="mt-0.5 font-medium">{batch.created_by}</p>
                </div>
                <div>
                  <span className="text-[var(--hr-muted)]">Last Updated</span>
                  <p className="mt-0.5 font-medium">
                    {new Date(batch.updated_at).toLocaleString("en-AU", { timeZone: "Australia/Sydney" })}
                  </p>
                </div>
                <div>
                  <span className="text-[var(--hr-muted)]">A7 Notification</span>
                  <p className="mt-0.5 font-medium">
                    {batch.notification_sent_at
                      ? new Date(batch.notification_sent_at).toLocaleString("en-AU", { timeZone: "Australia/Sydney" })
                      : "Not sent"}
                  </p>
                </div>
              </div>
            )}

            {/* Persistent Progress Bar */}
            <div className="space-y-2 rounded-[12px] border border-[var(--hr-border)] bg-card px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[var(--hr-ink)]">
                    {batch.counts.reviewed} of {batch.counts.total} reviewed
                  </span>
                  <span className="text-[var(--hr-success)]">{batch.counts.approved} approved</span>
                  <span className="text-[var(--hr-warning)]">{batch.counts.revision_requested} revision</span>
                  <span className="text-[var(--hr-destructive)]">{batch.counts.rejected} rejected</span>
                  <span className="text-[var(--hr-forest)] font-medium">{batch.counts.published} published</span>
                </div>
                <span className="text-[var(--hr-muted)]">{batch.counts.remaining} remaining</span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--hr-warm)]">
                <div className="bg-[var(--hr-success)] transition-all duration-300" style={{ width: `${approvedPct}%` }} />
                <div className="bg-[var(--hr-warning)] transition-all duration-300" style={{ width: `${revisionPct}%` }} />
                <div className="bg-[var(--hr-destructive)] transition-all duration-300" style={{ width: `${rejectedPct}%` }} />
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

            {/* Category Tabs & Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hr-border)] pb-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {categoryTabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setCategoryTab(t.key)}
                    className={`rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors ${
                      categoryTab === t.key
                        ? "bg-[var(--hr-forest)] text-white"
                        : "bg-card text-[var(--hr-muted)] border border-[var(--hr-border)] hover:text-[var(--hr-ink)]"
                    }`}
                  >
                    {t.label} ({t.count})
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px]">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--hr-muted)]" />
                  <input
                    ref={searchInputRef}
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search batch (Ctrl+K)..."
                    aria-label="Search items in batch"
                    className="h-8 w-full rounded-[8px] border border-[var(--hr-border)] bg-card pl-8 pr-3 text-xs focus:border-[var(--hr-forest)] focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filter by review status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 rounded-[8px] border border-[var(--hr-border)] bg-card px-2.5 text-xs focus:outline-none"
                >
                  <option value="all">All statuses</option>
                  <option value="awaiting">Awaiting review</option>
                  <option value="approved">Approved (unpublished)</option>
                  <option value="revision">Needs revision</option>
                  <option value="rejected">Rejected</option>
                  <option value="published">Published</option>
                  <option value="failed">Publication failed</option>
                </select>

                {suburbs.length > 0 && (
                  <select
                    aria-label="Filter by suburb"
                    value={suburbFilter}
                    onChange={(e) => setSuburbFilter(e.target.value)}
                    className="h-8 rounded-[8px] border border-[var(--hr-border)] bg-card px-2.5 text-xs focus:outline-none"
                  >
                    <option value="">All suburbs</option>
                    {suburbs.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Content Cards Grid */}
            {filteredItems.length === 0 ? (
              <div className="rounded-[12px] border border-[var(--hr-border)] bg-card p-10 text-center">
                <p className="text-sm font-medium">No content matches your filters.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategoryTab("all");
                    setStatusFilter("all");
                    setSuburbFilter("");
                    setSearchInput("");
                  }}
                  className="mt-3 rounded-[8px] border border-[var(--hr-border)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--hr-warm)]"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 pb-20 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
                {filteredItems.map((item) => {
                  const key = itemKey(item);
                  return (
                    <ContentCard
                      key={key}
                      item={item}
                      selected={selectedKeys.has(key)}
                      inspected={inspectedKey === key}
                      onToggleSelect={(target) => {
                        const k = itemKey(target);
                        setSelectedKeys((prev) => {
                          const next = new Set(prev);
                          if (next.has(k)) next.delete(k);
                          else next.add(k);
                          return next;
                        });
                      }}
                      onInspect={(target) => {
                        setPanelDefaultTab("overview");
                        setInspectedKey(itemKey(target));
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        {(selectedItems.length > 0 || approvedReadyItems.length > 0) && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--hr-border)] bg-card px-6 py-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
              <span className="font-semibold">{selectedItems.length} selected</span>
              <button
                type="button"
                onClick={() => setSelectedKeys(new Set(filteredItems.map(itemKey)))}
                className="font-medium text-[var(--hr-forest)] hover:underline"
              >
                Select visible ({filteredItems.length})
              </button>
              {selectedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedKeys(new Set())}
                  className="text-[var(--hr-muted)] hover:text-[var(--hr-ink)]"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedItems.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRejectTargets(selectedItems)}
                    className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-rose-300 px-3 text-xs font-medium text-[var(--hr-destructive)] hover:bg-rose-50 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRevisionTargets(selectedItems)}
                    className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[var(--hr-border)] px-3 text-xs font-medium hover:bg-[var(--hr-warm)] disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Request Revision</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitDecision(selectedItems, "approved")}
                    className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[var(--hr-forest)] px-3.5 text-xs font-semibold text-[var(--hr-forest)] hover:bg-[var(--hr-warm)] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Approve Selected</span>
                  </button>
                </>
              )}

              {publishTargets.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPublishDialogOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-4 text-xs font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Review &amp; Publish ({publishTargets.length})</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right-Hand Inspection Panel */}
      {inspectedItem && (
        <div className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[460px] lg:shrink-0 xl:w-[500px]">
          <ContentInspectionPanel
            batchId={batchId}
            item={inspectedItem}
            hasPrev={inspectedIndex > 0}
            hasNext={inspectedIndex >= 0 && inspectedIndex < filteredItems.length - 1}
            busy={busy}
            defaultTab={panelDefaultTab}
            onPrev={() =>
              inspectedIndex > 0 && setInspectedKey(itemKey(filteredItems[inspectedIndex - 1]!))
            }
            onNext={() =>
              inspectedIndex < filteredItems.length - 1 &&
              setInspectedKey(itemKey(filteredItems[inspectedIndex + 1]!))
            }
            onClose={() => setInspectedKey(null)}
            onApprove={(item, andNext) => submitDecision([item], "approved", { advanceNext: andNext })}
            onReject={(item) => setRejectTargets([item])}
            onRequestRevision={(item) => setRevisionTargets([item])}
            onDefer={(item) => submitDecision([item], "deferred", { advanceNext: true })}
            onSavedContent={refreshAll}
          />
        </div>
      )}

      {/* Dialogs */}
      {rejectTargets && (
        <RejectDialog
          count={rejectTargets.length}
          busy={busy}
          onClose={() => setRejectTargets(null)}
          onConfirm={async (reason, notes) => {
            await submitDecision(rejectTargets, "rejected", {
              rejectionReason: reason,
              reviewNotes: notes
            });
            setRejectTargets(null);
          }}
        />
      )}

      {revisionTargets && (
        <RevisionDialog
          count={revisionTargets.length}
          busy={busy}
          onClose={() => setRevisionTargets(null)}
          onConfirm={async (notes) => {
            await submitDecision(revisionTargets, "revision_requested", { reviewNotes: notes });
            setRevisionTargets(null);
          }}
        />
      )}

      {publishDialogOpen && (
        <PublishConfirmationDialog
          items={publishTargets}
          excludedItems={excludedPublishItems}
          busy={busy}
          onClose={() => setPublishDialogOpen(false)}
          onConfirm={executeBatchPublish}
        />
      )}

      {publishResults && (
        <BatchCompletionSummary
          results={publishResults}
          onClose={() => setPublishResults(null)}
          onRetryFailed={(failedRows) => {
            const retryItems = allItems.filter((i) =>
              failedRows.some((f) => f.content_type === i.content_type && f.record_id === i.id)
            );
            setPublishResults(null);
            if (retryItems.length > 0) executeBatchPublish(retryItems);
          }}
        />
      )}
    </div>
  );
}
