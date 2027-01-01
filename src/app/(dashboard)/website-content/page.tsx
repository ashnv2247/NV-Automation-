"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, ChevronRight, ClipboardList, ImageOff, Search } from "lucide-react";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import {
  formatSocialTime,
  getSydneyDayHeading,
  getSydneyDayKey
} from "@/components/hive/social-media/shared/social-ui";
import {
  DispatchEmptyState,
  DispatchErrorState,
  DispatchSkeletonRows,
  DispatchStatusLabel
} from "@/components/dispatch/shared/DispatchStates";
import {
  WorkflowPipeline,
  type WorkflowStageNode
} from "@/components/dispatch/workflow/WorkflowPipeline";
import { useWorkflowRealtime } from "@/hooks/use-workflow-realtime";
import { hiveHeaders } from "@/lib/hive/assets";
import {
  formatDispatchRelativeUpdated,
  getDivisionAEmployeeForStatus,
  isSydneyToday
} from "@/lib/hive/status-mapping";
import type { UnifiedWorkflowStatus } from "@/modules/canonical/workflow-contract";

interface ContentItem {
  id: string;
  title?: string;
  business_name?: string;
  suburb?: string | null;
  category?: string | null;
  business_category?: string | null;
  stored_image_url?: string | null;
  image_url?: string | null;
  workflow_status?: UnifiedWorkflowStatus;
  status: string;
  updated_at: string;
}

const STAGE_DEFS: Array<{
  key: string;
  step: string;
  label: string;
  description: string;
  matches: (wf: string) => boolean;
}> = [
  {
    key: "research",
    step: "01",
    label: "Research",
    description: "Newly researched records awaiting screening by Liam (A4).",
    matches: (wf) => wf === "pending_screening"
  },
  {
    key: "screening",
    step: "02",
    label: "Screening",
    description: "Checking local relevance, duplicates, and source authenticity.",
    matches: (wf) => wf === "screening"
  },
  {
    key: "preparation",
    step: "03",
    label: "Preparation",
    description: "Drafting and assembling approved records into publish-ready content.",
    matches: (wf) => wf === "pending_preparation" || wf === "preparing" || wf === "needs_revision"
  },
  {
    key: "qa",
    step: "04",
    label: "Quality check",
    description: "Independent automated QA verification by Ethan (A6).",
    matches: (wf) => wf === "pending_qa" || wf === "qa_in_progress"
  },
  {
    key: "human_review",
    step: "05",
    label: "Human review",
    description: "QA-passed items awaiting final editorial sign-off.",
    matches: (wf) => wf === "pending_human_review" || wf === "approved_for_publishing"
  },
  {
    key: "published",
    step: "06",
    label: "Published",
    description: "Confirmed live on Neighbourhood Voice.",
    matches: (wf) => wf === "published"
  }
];

function WebsiteContentInner() {
  const searchParams = useSearchParams();
  const [activeStage, setActiveStage] = useState(searchParams.get("stage") || "preparation");
  const [typeFilter, setTypeFilter] = useState<"all" | "event" | "business" | "offer">("all");
  const [teamFilter, setTeamFilter] = useState<"all" | "Liam" | "Noah" | "Ethan">("all");
  const [todayOnly, setTodayOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"records" | "activity">("records");
  const [expandedLogKey, setExpandedLogKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const queryKeys = useMemo(() => [["website-content-all"]], []);
  useWorkflowRealtime(queryKeys, 30_000);

  const { data, isLoading, error, refetch } = useQuery<{
    items: Array<ContentItem & { _type: "event" | "business" | "offer" }>;
  }>({
    queryKey: ["website-content-all"],
    queryFn: async () => {
      const [evRes, bizRes, offRes] = await Promise.all([
        fetch("/api/ops/canonical?type=event&page_size=200", { cache: "no-store" }),
        fetch("/api/ops/canonical?type=business&page_size=200", { cache: "no-store" }),
        fetch("/api/ops/canonical?type=offer&page_size=200", { cache: "no-store" })
      ]);
      const [ev, biz, off] = await Promise.all([evRes.json(), bizRes.json(), offRes.json()]);
      if (!ev.success || !biz.success || !off.success) {
        throw new Error("Could not load all content records.");
      }
      return {
        items: [
          ...(ev.data.items ?? []).map((x: ContentItem) => ({ ...x, _type: "event" as const })),
          ...(biz.data.items ?? []).map((x: ContentItem) => ({ ...x, _type: "business" as const })),
          ...(off.data.items ?? []).map((x: ContentItem) => ({ ...x, _type: "offer" as const }))
        ]
      };
    }
  });

  const allItems = useMemo(() => data?.items ?? [], [data?.items]);

  const stages: WorkflowStageNode[] = STAGE_DEFS.map((st) => ({
    key: st.key,
    step: st.step,
    label: st.label,
    count: data ? allItems.filter((i) => st.matches(i.workflow_status ?? i.status)).length : null,
    tooltip: st.description,
    active: activeStage === st.key
  }));

  const currentStageDef = STAGE_DEFS.find((s) => s.key === activeStage) ?? STAGE_DEFS[2]!;
  const exceptionCount = allItems.filter((i) =>
    ["needs_revision", "rejected", "publish_failed"].includes(i.workflow_status ?? i.status)
  ).length;

  const filtered = allItems
    .filter((i) => {
      const wf = i.workflow_status ?? i.status;
      if (activeStage === "exceptions") {
        if (!["needs_revision", "rejected", "publish_failed"].includes(wf)) return false;
      } else if (!currentStageDef.matches(wf)) {
        return false;
      }
      if (todayOnly && !isSydneyToday(i.updated_at)) return false;
      if (typeFilter !== "all" && i._type !== typeFilter) return false;
      if (teamFilter !== "all" && getDivisionAEmployeeForStatus(wf) !== teamFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const label = (i.business_name ?? i.title ?? "").toLowerCase();
        const sub = (i.suburb ?? "").toLowerCase();
        if (!label.includes(q) && !sub.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  const activityGrouped = useMemo(() => {
    const base = allItems
      .filter((i) => {
        const wf = i.workflow_status ?? i.status;
        if (todayOnly && !isSydneyToday(i.updated_at)) return false;
        if (typeFilter !== "all" && i._type !== typeFilter) return false;
        if (teamFilter !== "all" && getDivisionAEmployeeForStatus(wf) !== teamFilter) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const label = (i.business_name ?? i.title ?? "").toLowerCase();
          const sub = (i.suburb ?? "").toLowerCase();
          if (!label.includes(q) && !sub.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

    const map = new Map<string, typeof base>();
    for (const item of base) {
      const key = getSydneyDayKey(item.updated_at) || "unknown";
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [allItems, todayOnly, typeFilter, teamFilter, search]);

  return (
    <div className="min-h-full">
      <DispatchHeader variant="photo" image={hiveHeaders.websiteContent} backgroundPosition="center right" />

      <div className="space-y-6 px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hive-rule)] pb-4">
          <h1 className="hive-serif text-[32px] font-bold tracking-[-0.03em]">
            Website &amp; Content
          </h1>
          <div className="hive-mono flex flex-wrap items-center gap-4 text-[11px] uppercase tracking-wider text-[var(--hive-muted)]">
            <span>Dept. <strong className="text-[var(--hive-text)]">Content</strong></span>
            <span>|</span>
            <span>Team <strong className="text-[var(--hive-text)]">Liam · Noah · Ethan</strong></span>
          </div>
        </div>

        <WorkflowPipeline
          stages={stages}
          variant="chevrons"
          loading={isLoading}
          onSelect={(key) => setActiveStage(key)}
        />

        {/* Current stage header + filters */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hive-rule-soft)] pb-3">
            <div className="flex items-baseline gap-3">
              <span className="hive-mono text-xs font-bold tracking-wider text-[var(--hive-muted)]">
                {activeStage === "exceptions" ? "!!" : currentStageDef.step}
              </span>
              <h2 className="text-sm font-bold uppercase tracking-[0.08em]">
                {activeStage === "exceptions" ? "Needs attention & exceptions" : currentStageDef.label}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs italic text-[var(--hive-muted)]">
                {activeStage === "exceptions"
                  ? "Items needing revision, rejected, or with failed website publishing."
                  : currentStageDef.description}
              </p>
              {exceptionCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveStage(activeStage === "exceptions" ? "preparation" : "exceptions")}
                  className={`hive-mono rounded-[3px] border px-2.5 py-1 text-[11px] font-semibold ${
                    activeStage === "exceptions"
                      ? "border-[#9B342C] bg-[#9B342C] text-white"
                      : "border-[#C99B92] bg-[#F1D7D1] text-[#742821]"
                  }`}
                >
                  {exceptionCount} exceptions
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="hive-mono text-xs text-[var(--hive-muted)]">
              {filtered.length} records
            </span>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value as "all" | "Liam" | "Noah" | "Ethan")}
              className="h-9 rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] px-3 text-xs font-medium"
            >
              <option value="all">All team</option>
              <option value="Liam">Liam (A1, A4)</option>
              <option value="Noah">Noah (A2, A5)</option>
              <option value="Ethan">Ethan (A3, A6, A7)</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as "all" | "event" | "business" | "offer")}
              className="h-9 rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] px-3 text-xs font-medium"
            >
              <option value="all">All content</option>
              <option value="event">Events</option>
              <option value="business">Businesses</option>
              <option value="offer">Offers</option>
            </select>
            <button
              type="button"
              aria-pressed={todayOnly}
              onClick={() => setTodayOnly((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border px-3 text-xs font-semibold transition ${
                todayOnly
                  ? "border-[var(--hive-olive)] bg-[var(--hive-olive)] text-[#F5F0E5]"
                  : "border-[var(--hive-rule)] bg-[var(--hive-paper-light)] text-[var(--hive-text)] hover:bg-[#EDE6D8]"
              }`}
            >
              <span>Today only</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "activity"}
              onClick={() => setViewMode((m) => (m === "records" ? "activity" : "records"))}
              className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border px-3 text-xs font-semibold transition ${
                viewMode === "activity"
                  ? "border-[var(--hive-amber)] bg-[var(--hive-amber)] text-[#1D170E]"
                  : "border-[var(--hive-rule)] bg-[var(--hive-paper-light)] text-[var(--hive-text)] hover:bg-[#EDE6D8]"
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{viewMode === "activity" ? "Back to records" : "Activity log"}</span>
            </button>
            <div className="relative ml-auto min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hive-muted)]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search content..."
                className="h-9 w-full rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] pl-8 pr-3 text-xs"
              />
            </div>
          </div>
        </div>

        {error && (
          <DispatchErrorState
            message={error instanceof Error ? error.message : "Could not load records."}
            onRetry={() => void refetch()}
          />
        )}

        {isLoading ? (
          <DispatchSkeletonRows count={4} />
        ) : viewMode === "activity" ? (
          <div className="overflow-x-auto rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)]">
            {activityGrouped.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-[var(--hive-muted)]">
                No matching Website &amp; Content activity recorded for this filter.
              </div>
            ) : (
              <div className="min-w-[680px]">
                <div className="hive-mono grid grid-cols-[72px_92px_1fr_130px_140px_28px] gap-3 border-b border-[var(--hive-rule)] bg-[#D7D4C6] px-4 py-2 text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#35372F]">
                  <span>Time</span>
                  <span>Employee</span>
                  <span>Activity</span>
                  <span>Type</span>
                  <span>Outcome</span>
                  <span />
                </div>
                {activityGrouped.map(([dayKey, rows], gIdx) => (
                  <div key={dayKey}>
                    <div
                      className={`hive-mono border-b border-[var(--hive-rule)] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] ${
                        gIdx === 0 ? "bg-[#F2D38F] text-[#2C2210]" : "bg-[#C9D1BC] text-[#213022]"
                      }`}
                    >
                      {getSydneyDayHeading(dayKey)}
                    </div>
                    <div className="divide-y divide-[var(--hive-rule-soft)]">
                      {rows.map((item) => {
                        const rowKey = `${item._type}-${item.id}`;
                        const title = item.business_name ?? item.title ?? "Untitled";
                        const wf = item.workflow_status ?? item.status;
                        const emp = getDivisionAEmployeeForStatus(wf);
                        const detailHref = `/${item._type === "event" ? "events" : item._type === "business" ? "businesses" : "offers"}/${item.id}`;
                        const isExpanded = expandedLogKey === rowKey;
                        const actionText =
                          wf === "published"
                            ? `Published “${title}” to Neighbourhood Voice.`
                            : wf === "pending_human_review"
                              ? `Submitted “${title}” for human review.`
                              : wf === "needs_revision"
                                ? `Flagged “${title}” for revision.`
                                : wf === "rejected"
                                  ? `Rejected “${title}”.`
                                  : `Updated “${title}” (${wf.replaceAll("_", " ")}).`;

                        return (
                          <div key={rowKey}>
                            <button
                              type="button"
                              onClick={() => setExpandedLogKey(isExpanded ? null : rowKey)}
                              className="grid w-full grid-cols-[72px_92px_1fr_130px_140px_28px] items-center gap-3 px-4 py-3 text-left text-[13px] transition hover:bg-[#EFEADF]"
                            >
                              <span className="hive-mono text-[12px] text-[var(--hive-muted)]">
                                {formatSocialTime(item.updated_at)}
                              </span>
                              <span className="inline-flex w-fit rounded-[3px] border border-[var(--hive-rule)] bg-[#E8E2D2] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--hive-text)]">
                                {emp}
                              </span>
                              <span className="truncate text-[var(--hive-text)]">{actionText}</span>
                              <span className="hive-mono truncate text-[11px] uppercase text-[var(--hive-muted)]">
                                {item._type}
                              </span>
                              <DispatchStatusLabel status={wf} />
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4 text-[var(--hive-muted)]" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-[var(--hive-muted)]" aria-hidden="true" />
                              )}
                            </button>
                            {isExpanded && (
                              <div className="border-t border-[var(--hive-rule-soft)] bg-[#EBE5D6]/60 px-6 py-3 text-[11.5px] text-[#4C4E45]">
                                <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                                  <p className="hive-mono font-bold uppercase tracking-wider">Record metadata</p>
                                  <Link href={detailHref} className="font-semibold text-[var(--hive-olive)] hover:underline">
                                    Open {item._type} →
                                  </Link>
                                </div>
                                <pre className="hive-mono overflow-x-auto whitespace-pre-wrap text-[11px]">
                                  {JSON.stringify(
                                    {
                                      id: item.id,
                                      type: item._type,
                                      status: wf,
                                      suburb: item.suburb ?? null,
                                      updated_at: item.updated_at
                                    },
                                    null,
                                    2
                                  )}
                                </pre>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <DispatchEmptyState
            showTray
            title="No records in this stage"
            description="Select another workflow stage above or adjust your filters."
          />
        ) : (
          <div className="divide-y divide-[var(--hive-rule-soft)] border-t border-b border-[var(--hive-rule)]">
            {filtered.map((item) => {
              const title = item.business_name ?? item.title ?? "Untitled";
              const img = item.stored_image_url || item.image_url;
              const wf = item.workflow_status ?? item.status;
              const emp = getDivisionAEmployeeForStatus(wf);
              const detailHref = `/${item._type === "event" ? "events" : item._type === "business" ? "businesses" : "offers"}/${item.id}`;
              return (
                <div
                  key={`${item._type}-${item.id}`}
                  className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-4 py-3.5 sm:grid-cols-[128px_minmax(0,1fr)_auto_auto_auto_auto]"
                >
                  <div className="h-[68px] w-full overflow-hidden rounded-[3px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-deep)]">
                    {img ? (
                      <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-[var(--hive-muted)]">
                        <ImageOff className="h-4 w-4 opacity-50" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <Link href={detailHref} className="hive-serif block truncate text-[16px] font-bold text-[var(--hive-text)] hover:underline">
                      {title}
                    </Link>
                    <p className="hive-mono mt-0.5 truncate text-[10px] uppercase tracking-wider text-[var(--hive-muted)]">
                      {item.suburb || "Eastern Suburbs"} · {item.category ?? item.business_category ?? item._type}
                    </p>
                  </div>
                  <div className="hidden sm:block">
                    <DispatchStatusLabel status={wf} overrideLabel={item._type.toUpperCase()} />
                  </div>
                  <span className="hidden text-xs font-medium text-[var(--hive-text)] sm:block">
                    {emp}
                  </span>
                  <span className="hive-mono hidden whitespace-nowrap text-[11px] text-[var(--hive-muted)] sm:block">
                    {formatDispatchRelativeUpdated(item.updated_at)}
                  </span>
                  <Link
                    href={detailHref}
                    className="hive-btn-olive col-span-2 !min-h-[34px] !px-3.5 !text-xs sm:col-span-1"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function WebsiteContentPage() {
  return (
    <Suspense fallback={<div className="p-8"><DispatchSkeletonRows count={4} /></div>}>
      <WebsiteContentInner />
    </Suspense>
  );
}
