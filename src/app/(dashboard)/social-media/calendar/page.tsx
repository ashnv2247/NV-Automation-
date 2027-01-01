"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ImageOff, Info, MapPin } from "lucide-react";
import {
  PlatformIcon,
  SocialBanner,
  SocialEmptyState,
  SocialErrorState,
  SocialPageHeader,
  SocialStatusPill,
  formatSocialTime
} from "@/components/hive/social-media/shared/social-ui";
import { socialAssets } from "@/lib/hive/social-media-assets";
import { DIVB_TIMEZONE, isSafeHttpsUrl, type DivBPostRecord } from "@/types/division-b";

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

function getSydneyTodayParts() {
  const iso = new Date().toLocaleDateString("en-CA", { timeZone: DIVB_TIMEZONE });
  const [y, m, d] = iso.split("-").map(Number);
  return { iso, year: y ?? 2027, month: (m ?? 1) - 1, day: d ?? 1 };
}

function buildMonthCells(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const startDow = first.getUTCDay(); // 0=Sun..6=Sat
  const offset = startDow === 0 ? 6 : startDow - 1; // Monday start
  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < 35; i++) {
    const dt = new Date(Date.UTC(year, month, 1 - offset + i));
    cells.push({
      iso: dt.toISOString().slice(0, 10),
      day: dt.getUTCDate(),
      inMonth: dt.getUTCMonth() === month
    });
  }
  const lastInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  if (offset + lastInMonth > 35) {
    for (let i = 35; i < 42; i++) {
      const dt = new Date(Date.UTC(year, month, 1 - offset + i));
      cells.push({
        iso: dt.toISOString().slice(0, 10),
        day: dt.getUTCDate(),
        inMonth: dt.getUTCMonth() === month
      });
    }
  }
  return cells;
}

export default function SocialMediaCalendarPage() {
  const today = useMemo(() => getSydneyTodayParts(), []);
  const [year, setYear] = useState(today.year);
  const [month, setMonth] = useState(today.month);
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [selectedDate, setSelectedDate] = useState(today.iso);
  const [platformFilter, setPlatformFilter] = useState<string>("all");

  const { data, isLoading, error, refetch } = useQuery<{
    posts: DivBPostRecord[];
  }>({
    queryKey: ["social-media-calendar"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/calendar", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load publishing calendar.");
      }
      return json.data;
    }
  });

  const allPosts = useMemo(() => data?.posts ?? [], [data]);

  const filteredPosts = useMemo(() => {
    if (platformFilter === "all") return allPosts;
    return allPosts.filter((p) => {
      if (platformFilter === "instagram") return Boolean(p.captions?.instagram);
      if (platformFilter === "facebook") return Boolean(p.captions?.facebook);
      return true;
    });
  }, [allPosts, platformFilter]);

  const postsByDay = useMemo(() => {
    const map = new Map<string, DivBPostRecord[]>();
    for (const p of filteredPosts) {
      const rawDate = p.scheduled_at ?? p.updated_at;
      if (!rawDate) continue;
      const dayKey = new Date(rawDate).toLocaleDateString("en-CA", { timeZone: DIVB_TIMEZONE });
      const list = map.get(dayKey) ?? [];
      list.push(p);
      map.set(dayKey, list);
    }
    return map;
  }, [filteredPosts]);

  const cells = useMemo(() => buildMonthCells(year, month), [year, month]);

  const visibleCells = useMemo(() => {
    if (viewMode === "month") return cells;
    const idx = cells.findIndex((c) => c.iso === selectedDate);
    if (idx === -1) return cells.slice(0, 7);
    const weekStart = Math.floor(idx / 7) * 7;
    return cells.slice(weekStart, weekStart + 7);
  }, [cells, selectedDate, viewMode]);

  const monthLabel = new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-AU", {
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });

  const selectedDayLabel = new Date(`${selectedDate}T12:00:00Z`).toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });

  const selectedPosts = postsByDay.get(selectedDate) ?? [];
  const approvedCount = filteredPosts.filter((p) => p.status === "approved" || p.status === "published").length;
  const awaitingCount = filteredPosts.filter((p) => p.status === "pending_review").length;
  const draftCount = filteredPosts.filter((p) => p.status === "pending" || p.status === "preparing" || p.status === "needs_revision").length;

  function stepMonth(delta: number) {
    const dt = new Date(Date.UTC(year, month + delta, 1));
    setYear(dt.getUTCFullYear());
    setMonth(dt.getUTCMonth());
  }

  return (
    <div className="min-h-full bg-[#EEE9DA]">
      <SocialBanner image={socialAssets.headers.calendar} />

      <div className="space-y-4 px-6 py-5 sm:px-8">
        <SocialPageHeader
          title="Publishing calendar"
          right={
            <span className="inline-flex items-center gap-2 rounded-[4px] border border-[#D8B45E] bg-[#F2D38F]/85 px-3 py-1.5 text-[12px] font-medium text-[#2C2210]">
              <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Visibility only · live publishing disabled</span>
            </span>
          }
        />

        {error && (
          <SocialErrorState
            message={error instanceof Error ? error.message : "Could not load calendar."}
            onRetry={() => void refetch()}
          />
        )}

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label="Previous month"
              className="grid h-9 w-9 place-items-center border-r border-[#C9C3B4] hover:bg-[#E8E2D2]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="hive-serif min-w-[116px] px-3 text-center text-[15px] font-bold text-[#22251F]">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label="Next month"
              className="grid h-9 w-9 place-items-center border-l border-[#C9C3B4] hover:bg-[#E8E2D2]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setYear(today.year);
              setMonth(today.month);
              setSelectedDate(today.iso);
            }}
            className="hive-btn-paper !min-h-[36px] !px-3.5 !text-[12.5px]"
          >
            Today
          </button>

          <div className="inline-flex overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]">
            {(["month", "week"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3.5 py-1.5 text-[12.5px] font-semibold capitalize transition ${
                  viewMode === mode ? "bg-[#EFB64D] text-[#221A0D]" : "text-[#4C4E45] hover:bg-[#E8E2D2]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by platform"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="h-9 rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] px-3 text-[12.5px] font-medium text-[#22251F]"
          >
            <option value="all">All platforms</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
          </select>
        </div>

        {/* Main 75/25 Grid */}
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-9">
            <div className="overflow-x-auto rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]">
              <div className="min-w-[640px]">
                <div className="grid grid-cols-7 border-b border-[#C9C3B4] bg-[#D7D4C6]">
                  {WEEKDAYS.map((wd) => (
                    <div
                      key={wd}
                      className="hive-mono px-2 py-2 text-center text-[10.5px] font-bold tracking-[0.1em] text-[#35372F]"
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                {isLoading ? (
                  <div className="h-[360px] animate-pulse bg-[#EBE5D6]" />
                ) : (
                  <div className="grid grid-cols-7 divide-x divide-y divide-[#D6D0BF]">
                    {visibleCells.map((cell) => {
                      const items = postsByDay.get(cell.iso) ?? [];
                      const isSelected = cell.iso === selectedDate;
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          onClick={() => setSelectedDate(cell.iso)}
                          className={`flex min-h-[96px] flex-col p-1.5 text-left transition ${
                            !cell.inMonth ? "bg-[#E8E2D2]/55 text-[#8A887C]" : "bg-[#F5F1E5]"
                          } ${isSelected ? "ring-2 ring-inset ring-[#D8A33B] bg-[#F8F1E1]" : "hover:bg-[#EFEADF]"}`}
                        >
                          <span className="hive-mono mb-1 text-[11px] font-bold">
                            {cell.day}
                          </span>
                          <div className="w-full space-y-1">
                            {items.slice(0, 2).map((item) => {
                              const plat = item.captions?.instagram ? "instagram" : "facebook";
                              const chipCls =
                                item.status === "pending_review"
                                  ? "bg-[#F2D38F] text-[#2B210E]"
                                  : item.status === "approved" || item.status === "published"
                                    ? "bg-[#C9D1BC] text-[#213022]"
                                    : "border border-dashed border-[#B5AF9E] bg-transparent text-[#55574E]";
                              return (
                                <span
                                  key={item.id}
                                  className={`flex items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[10px] font-medium ${chipCls}`}
                                >
                                  <PlatformIcon platform={plat} className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate">{item.title ?? item.deliverable_key}</span>
                                </span>
                              );
                            })}
                            {items.length > 2 && (
                              <span className="hive-mono block text-[9.5px] font-semibold text-[#66685E]">
                                +{items.length - 2} more
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Legend */}
            <div className="mt-3 flex flex-wrap items-center gap-5 text-[11.5px] text-[#4C4E45]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[2px] bg-[#C9D1BC] border border-[#9EAB8E]" />
                Approved ({approvedCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[2px] bg-[#F2D38F] border border-[#D8B45E]" />
                Awaiting approval ({awaitingCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[2px] border border-dashed border-[#9E9886]" />
                Draft ({draftCount})
              </span>
            </div>
          </div>

          {/* Right 25%: Selected Day Detail */}
          <aside className="lg:col-span-3">
            <div className="rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] p-4">
              <h2 className="hive-serif text-[19px] font-bold text-[#22251F]">{selectedDayLabel}</h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-[#66685E]">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Australia/Sydney</span>
              </p>

              <div className="mt-4 space-y-3">
                {selectedPosts.length === 0 ? (
                  <SocialEmptyState
                    image={socialAssets.empty.calendar}
                    title="Nothing planned"
                    description="No posts are scheduled for this date."
                  />
                ) : (
                  selectedPosts.map((post) => {
                    const img = post.media?.[0]?.url && isSafeHttpsUrl(post.media[0].url) ? post.media[0].url : null;
                    const plat = post.captions?.instagram ? "instagram" : "facebook";
                    return (
                      <Link
                        key={post.id}
                        href={`/division-b/content-studio/${post.id}`}
                        className="block overflow-hidden rounded-[4px] border border-[#C9C3B4] bg-white/80 transition hover:border-[#405747]"
                      >
                        <div className="flex items-center justify-between border-b border-[#E6E0D0] px-2.5 py-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <PlatformIcon platform={plat} className="h-3.5 w-3.5" />
                            {formatSocialTime(post.scheduled_at ?? post.updated_at)}
                          </span>
                          <SocialStatusPill status={post.status} />
                        </div>
                        <div className="aspect-[16/9] bg-[#E5DFCE]">
                          {img ? (
                            <img src={img} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="grid h-full w-full place-items-center text-[#66685E]">
                              <ImageOff className="h-5 w-5 opacity-45" aria-hidden="true" />
                            </div>
                          )}
                        </div>
                        <div className="p-2.5">
                          <p className="hive-serif text-[14px] font-bold text-[#22251F]">
                            {post.title ?? post.deliverable_key}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11.5px] text-[#66685E]">
                            {post.captions?.[plat]?.caption ?? "Open to inspect details."}
                          </p>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
