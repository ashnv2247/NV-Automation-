"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronRight,
  ImageOff,
  LayoutGrid,
  List,
  MapPin,
  Search,
  Table2
} from "lucide-react";
import { CanonicalGridPage } from "@/components/canonical/canonical-grid-page";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import {
  DispatchEmptyState,
  DispatchErrorState,
  DispatchSkeletonRows,
  DispatchStatusLabel
} from "@/components/dispatch/shared/DispatchStates";
import { useWorkflowRealtime } from "@/hooks/use-workflow-realtime";
import { hiveHeaders } from "@/lib/hive/assets";
import {
  formatDispatchDate,
  formatDispatchShortDate,
  formatDispatchRelativeUpdated,
  isSydneyToday
} from "@/lib/hive/status-mapping";
import type { CanonicalContentType, UnifiedWorkflowStatus } from "@/modules/canonical/workflow-contract";

interface DirectoryRecord {
  id: string;
  title?: string;
  business_name?: string;
  description?: string | null;
  category?: string | null;
  business_category?: string | null;
  suburb?: string | null;
  venue?: string | null;
  starts_at?: string | null;
  expires_at?: string | null;
  discount_info?: string | null;
  stored_image_url?: string | null;
  image_url?: string | null;
  status: string;
  workflow_status?: UnifiedWorkflowStatus;
  is_published: boolean;
  updated_at: string;
}

type ViewMode = "cards" | "list" | "table";

interface GroupDef {
  key: string;
  label: string;
  description: string;
  badgeBg: string;
  matches: (r: DirectoryRecord) => boolean;
}

function getGroupsForType(type: CanonicalContentType): GroupDef[] {
  const isExpiredOffer = (r: DirectoryRecord) =>
    type === "offer" && Boolean(r.expires_at && new Date(r.expires_at).getTime() < Date.now());

  const base: GroupDef[] = [
    {
      key: "ready",
      label: type === "offer" ? "Needs review" : "Ready for review",
      description: "Prepared and checked, ready for editorial review.",
      badgeBg: "bg-[var(--hive-amber)] text-[#1D170E]",
      matches: (r) => !isExpiredOffer(r) && (r.workflow_status === "pending_human_review" || r.workflow_status === "approved_for_publishing")
    },
    {
      key: "preparing",
      label: "Being prepared",
      description: "In production — drafting, sourcing assets, and finalising details.",
      badgeBg: "bg-[var(--hive-olive)] text-[#F6F0E5]",
      matches: (r) =>
        !isExpiredOffer(r) &&
        ["pending_screening", "screening", "pending_preparation", "preparing"].includes(r.workflow_status ?? "")
    },
    {
      key: "qa",
      label: "Awaiting quality check",
      description: "Draft ready for independent verification by Ethan (A6).",
      badgeBg: "bg-[#6E7467] text-[#F6F0E5]",
      matches: (r) => !isExpiredOffer(r) && ["pending_qa", "qa_in_progress"].includes(r.workflow_status ?? "")
    },
    {
      key: "attention",
      label: "Needs attention",
      description: "Returned for revision, rejected, or failed website publishing.",
      badgeBg: "bg-[#9B342C] text-[#F6F0E5]",
      matches: (r) => !isExpiredOffer(r) && ["needs_revision", "rejected", "publish_failed"].includes(r.workflow_status ?? "")
    },
    {
      key: "published",
      label: "Published",
      description: "Confirmed live on Neighbourhood Voice.",
      badgeBg: "bg-[#C7D0BB] text-[#223326]",
      matches: (r) => !isExpiredOffer(r) && (r.workflow_status === "published" || r.is_published)
    }
  ];

  if (type === "offer") {
    base.push({
      key: "expired",
      label: "Expired",
      description: "Offers whose expiry date has passed.",
      badgeBg: "bg-[#D5CEBC] text-[#4C4F47]",
      matches: (r) => isExpiredOffer(r)
    });
  }

  return base;
}

export function DispatchContentDirectory({
  type,
  title,
  headerImage
}: {
  type: CanonicalContentType;
  title: string;
  headerImage: string;
}) {
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [search, setSearch] = useState("");
  const [suburbFilter, setSuburbFilter] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [todayOnly, setTodayOnly] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const realtimeKeys = useMemo(() => [["dispatch-dir", type]], [type]);
  useWorkflowRealtime(realtimeKeys, 30_000);

  const { data, isLoading, error, refetch } = useQuery<{ items: DirectoryRecord[]; total: number }>({
    queryKey: ["dispatch-dir", type],
    queryFn: async () => {
      const res = await fetch(`/api/ops/canonical?type=${type}&page_size=200`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message ?? `Failed to load ${title}.`);
      return json.data;
    }
  });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const groups = useMemo(() => getGroupsForType(type), [type]);

  const suburbs = useMemo(
    () => Array.from(new Set(items.map((i) => i.suburb).filter((s): s is string => Boolean(s)))).sort(),
    [items]
  );

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (todayOnly && !isSydneyToday(item.updated_at)) return false;
      if (suburbFilter !== "all" && item.suburb !== suburbFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const name = ((type === "business" ? item.business_name : item.title) ?? "").toLowerCase();
        const sub = (item.suburb ?? "").toLowerCase();
        const cat = (item.category ?? item.business_category ?? "").toLowerCase();
        if (!name.includes(q) && !sub.includes(q) && !cat.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, suburbFilter, todayOnly, type]);

  const readyCount = groups[0] ? items.filter(groups[0].matches).length : 0;
  const prepCount = groups[1] ? items.filter(groups[1].matches).length : 0;
  const pubCount = groups.find((g) => g.key === "published")
    ? items.filter(groups.find((g) => g.key === "published")!.matches).length
    : 0;

  const basePath = type === "event" ? "/events" : type === "business" ? "/businesses" : "/offers";

  return (
    <div className="min-h-full">
      <DispatchHeader
        variant={type === "event" ? "photo" : "compact"}
        image={headerImage}
        backgroundPosition="center right"
      />

      <div className="space-y-6 px-6 py-6 sm:px-8">
        {/* Title + Summary Counters */}
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hive-rule)] pb-4">
          <h1 className="hive-serif text-[32px] font-bold tracking-[-0.03em]">{title}</h1>
          <div className="hive-mono flex flex-wrap items-center gap-6 text-[11px] uppercase tracking-wider text-[var(--hive-muted)]">
            <div className="flex items-baseline gap-2">
              <strong className="text-lg font-semibold text-[var(--hive-text)]">
                {data ? items.length : "—"}
              </strong>
              <span>Total</span>
            </div>
            <div className="flex items-baseline gap-2 border-l border-[var(--hive-rule-soft)] pl-5">
              <strong className="text-lg font-semibold text-[var(--hive-text)]">
                {data ? readyCount : "—"}
              </strong>
              <span>Ready</span>
            </div>
            <div className="flex items-baseline gap-2 border-l border-[var(--hive-rule-soft)] pl-5">
              <strong className="text-lg font-semibold text-[var(--hive-text)]">
                {data ? prepCount : "—"}
              </strong>
              <span>Preparing</span>
            </div>
            <div className="flex items-baseline gap-2 border-l border-[var(--hive-rule-soft)] pl-5">
              <strong className="text-lg font-semibold text-[var(--hive-text)]">
                {data ? pubCount : "—"}
              </strong>
              <span>Published</span>
            </div>
          </div>
        </div>

        {/* Filter & View Switcher Bar */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="h-9 rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] px-3 text-xs font-medium"
          >
            <option value="all">All stages</option>
            {groups.map((g) => (
              <option key={g.key} value={g.key}>{g.label}</option>
            ))}
          </select>
          <select
            value={suburbFilter}
            onChange={(e) => setSuburbFilter(e.target.value)}
            className="h-9 rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] px-3 text-xs font-medium"
          >
            <option value="all">All suburbs</option>
            {suburbs.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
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
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Today only</span>
          </button>
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--hive-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${title.toLowerCase()}...`}
              className="h-9 w-full rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] pl-8 pr-3 text-xs"
            />
          </div>

          <div className="ml-auto inline-flex rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] p-0.5">
            {(
              [
                { key: "cards", label: "Cards", icon: LayoutGrid },
                { key: "list", label: "List", icon: List },
                { key: "table", label: "Table", icon: Table2 }
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setViewMode(opt.key)}
                  className={`inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-xs font-semibold transition ${
                    viewMode === opt.key
                      ? "bg-[var(--hive-olive)] text-[#F6F0E5]"
                      : "text-[var(--hive-muted)] hover:text-[var(--hive-text)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {viewMode === "table" ? (
          <div className="rounded-[5px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] p-4">
            <CanonicalGridPage
              type={type}
              heading={title}
              subheading={`Administrative table for ${title}.`}
            />
          </div>
        ) : error ? (
          <DispatchErrorState
            message={error instanceof Error ? error.message : "Could not load records."}
            onRetry={() => void refetch()}
          />
        ) : isLoading ? (
          <DispatchSkeletonRows count={4} />
        ) : filteredItems.length === 0 ? (
          <DispatchEmptyState
            showTray
            title={`No ${title.toLowerCase()} match these filters`}
            description="Try clearing your search or suburb filter, or switch to Table view to add a new record."
          />
        ) : (
          <div className="space-y-7">
            {groups
              .filter((g) => groupFilter === "all" || groupFilter === g.key)
              .map((group) => {
                const groupRows = filteredItems.filter(group.matches);
                if (groupRows.length === 0) return null;
                const isCollapsed = Boolean(collapsedGroups[group.key]);

                return (
                  <section key={group.key} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hive-rule-soft)] pb-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({ ...prev, [group.key]: !prev[group.key] }))
                        }
                        className="inline-flex items-center gap-2 text-left"
                      >
                        <span className={`hive-group-tag ${group.badgeBg}`}>
                          {isCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                          <span>{group.label}</span>
                          <span className="hive-mono opacity-90">({groupRows.length})</span>
                        </span>
                      </button>
                      <p className="hidden text-xs italic text-[var(--hive-muted)] sm:block">
                        {group.description}
                      </p>
                    </div>

                    {!isCollapsed && (
                      viewMode === "cards" && type === "event" ? (
                        <div className="grid gap-4 md:grid-cols-2">
                          {groupRows.map((rec) => {
                            const img = rec.stored_image_url || rec.image_url;
                            return (
                              <div
                                key={rec.id}
                                className="hive-card flex overflow-hidden transition hover:border-[var(--hive-olive)]"
                              >
                                <div className="w-[140px] shrink-0 bg-[var(--hive-paper-deep)] sm:w-[168px]">
                                  {img ? (
                                    <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />
                                  ) : (
                                    <div className="grid h-full w-full place-items-center text-[var(--hive-muted)]">
                                      <ImageOff className="h-5 w-5 opacity-50" />
                                    </div>
                                  )}
                                </div>
                                <div className="flex min-w-0 flex-1 flex-col p-4">
                                  <h3 className="hive-serif line-clamp-2 text-[16px] font-bold leading-snug">
                                    {rec.title}
                                  </h3>
                                  <div className="mt-1.5 space-y-0.5 text-xs text-[var(--hive-muted)]">
                                    <p className="flex items-center gap-1.5">
                                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                                      <span>{formatDispatchShortDate(rec.starts_at)}</span>
                                    </p>
                                    <p className="flex items-center gap-1.5 truncate">
                                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                                      <span className="truncate">{rec.venue || rec.suburb || "Eastern Suburbs"}</span>
                                    </p>
                                  </div>
                                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                                    <DispatchStatusLabel status={rec.workflow_status ?? rec.status} />
                                    <Link
                                      href={`${basePath}/${rec.id}`}
                                      className="hive-btn-olive !min-h-[32px] !px-3 !text-xs"
                                    >
                                      <span>{group.key === "ready" ? "Review" : "Open"}</span>
                                      <ArrowRight className="h-3 w-3" />
                                    </Link>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : viewMode === "cards" && type === "business" && group.key === "preparing" ? (
                        /* Businesses "Being prepared": Compact Archival Index Rows */
                        <div className="divide-y divide-[var(--hive-rule-soft)] border-y border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)]">
                          {groupRows.map((rec) => (
                            <Link
                              key={rec.id}
                              href={`${basePath}/${rec.id}`}
                              className="grid grid-cols-[28px_72px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-sm transition hover:bg-[#EDE6D8] sm:grid-cols-[28px_84px_minmax(0,1.4fr)_minmax(0,1fr)_auto]"
                            >
                              <span className="hive-mono text-center text-[var(--hive-muted)]">▤</span>
                              <span className="hive-mono text-[11px] text-[var(--hive-muted)]">
                                B-{rec.id.slice(0, 4).toUpperCase()}
                              </span>
                              <span className="hive-serif truncate font-bold text-[var(--hive-text)]">
                                {rec.business_name}
                              </span>
                              <span className="hidden truncate text-xs text-[var(--hive-muted)] sm:block">
                                {[rec.business_category, rec.suburb].filter(Boolean).join(" · ") || "Business"}
                              </span>
                              <span className="hive-mono rounded-[2px] border border-[var(--hive-rule)] px-3 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--hive-text)]">
                                Preparing
                              </span>
                            </Link>
                          ))}
                        </div>
                      ) : viewMode === "cards" ? (
                        /* Businesses & Offers: Editorial Horizontal Archive Strips */
                        <div className="divide-y divide-[var(--hive-rule-soft)] border-y border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)]">
                          {groupRows.map((rec) => {
                            const img = rec.stored_image_url || rec.image_url;
                            const name = type === "business" ? rec.business_name : rec.title;
                            const sub =
                              type === "business"
                                ? [rec.business_category, rec.suburb].filter(Boolean).join(" · ")
                                : [rec.business_name, rec.discount_info || rec.category].filter(Boolean).join(" · ");
                            const refCode = `${type === "business" ? "B" : "O"}-${rec.id.slice(0, 4).toUpperCase()}`;
                            return (
                              <Link
                                key={rec.id}
                                href={`${basePath}/${rec.id}`}
                                className="grid grid-cols-[100px_minmax(0,1fr)] items-center gap-4 px-3 py-3 transition hover:bg-[#EDE6D8] sm:grid-cols-[200px_minmax(0,1fr)_auto_auto]"
                              >
                                <div className="h-[72px] w-full overflow-hidden rounded-[2px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-deep)]">
                                  {img ? (
                                    <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />
                                  ) : (
                                    <div className="grid h-full w-full place-items-center text-[var(--hive-muted)]">
                                      <ImageOff className="h-4 w-4 opacity-50" />
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="hive-mono text-[10px] text-[var(--hive-muted)]">{refCode}</p>
                                  <p className="hive-serif truncate text-[17px] font-bold text-[var(--hive-text)]">
                                    {name}
                                  </p>
                                  <p className="truncate text-xs text-[var(--hive-muted)]">{sub || "—"}</p>
                                </div>
                                <div className="hidden text-right sm:block">
                                  <p className="hive-mono text-[10px] uppercase tracking-wider text-[var(--hive-muted)]">
                                    {type === "offer" ? "Expires" : "Updated"}
                                  </p>
                                  <p className="hive-mono text-xs font-medium text-[var(--hive-text)]">
                                    {type === "offer"
                                      ? rec.expires_at ? formatDispatchDate(rec.expires_at) : "Ongoing"
                                      : formatDispatchRelativeUpdated(rec.updated_at)}
                                  </p>
                                </div>
                                <div className="col-span-2 flex justify-start sm:col-span-1 sm:justify-end">
                                  {group.key === "ready" ? (
                                    <span className="hive-btn-amber !min-h-[34px] !px-4 !text-xs">
                                      Review <ArrowRight className="h-3.5 w-3.5" />
                                    </span>
                                  ) : (
                                    <DispatchStatusLabel status={rec.workflow_status ?? rec.status} />
                                  )}
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      ) : (
                        /* Compact List View */
                        <div className="divide-y divide-[var(--hive-rule-soft)] rounded-[4px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)]">
                          {groupRows.map((rec) => {
                            const name = type === "business" ? rec.business_name : rec.title;
                            return (
                              <Link
                                key={rec.id}
                                href={`${basePath}/${rec.id}`}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-[#EDE6D8]"
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <span className="hive-mono text-[11px] text-[var(--hive-muted)]">
                                    {type[0]!.toUpperCase()}-{rec.id.slice(0, 4).toUpperCase()}
                                  </span>
                                  <span className="hive-serif truncate font-bold">{name}</span>
                                </div>
                                <div className="flex items-center gap-4">
                                  <span className="hidden text-xs text-[var(--hive-muted)] sm:inline">
                                    {rec.suburb || "—"}
                                  </span>
                                  <DispatchStatusLabel status={rec.workflow_status ?? rec.status} />
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      )
                    )}
                  </section>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}

export const DISPATCH_HEADERS_BY_TYPE = {
  event: hiveHeaders.events,
  business: hiveHeaders.businesses,
  offer: hiveHeaders.offers
} as const;
