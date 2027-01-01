"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import {
  SocialBanner,
  SocialErrorState,
  SocialPageHeader,
  SocialStatusPill,
  formatSocialTime,
  getSydneyDayHeading,
  getSydneyDayKey,
  humanizeActivityAction
} from "@/components/hive/social-media/shared/social-ui";
import { socialAssets } from "@/lib/hive/social-media-assets";
import { isSydneyToday } from "@/lib/hive/status-mapping";
import type { DivBActivityLogRecord, DivBEmployeeRecord } from "@/types/division-b";

export default function SocialMediaActivityPage() {
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [todayOnly, setTodayOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: empData } = useQuery<{ employees: DivBEmployeeRecord[] }>({
    queryKey: ["social-media-employees"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/employees", { cache: "no-store" });
      const json = await res.json();
      return json.success ? json.data : { employees: [] };
    },
    staleTime: 60_000
  });

  const { data, isLoading, error, refetch } = useQuery<{ logs: DivBActivityLogRecord[] }>({
    queryKey: ["social-media-activity-logs"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/activity?limit=150", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load activity logs.");
      }
      return json.data;
    }
  });

  const employees = useMemo(() => empData?.employees ?? [], [empData]);
  const empById = useMemo(() => new Map(employees.map((e) => [e.id, e.name])), [employees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.logs ?? []).filter((log) => {
      if (todayOnly && !isSydneyToday(log.created_at)) return false;
      if (employeeFilter !== "all" && log.employee_id !== employeeFilter) return false;
      if (statusFilter !== "all" && log.status !== statusFilter) return false;
      if (q) {
        const text = `${log.action} ${humanizeActivityAction(log.action, log.job_code)} ${log.entity_type} ${log.job_code ?? ""}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [data, employeeFilter, statusFilter, todayOnly, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, DivBActivityLogRecord[]>();
    for (const log of filtered) {
      const dayKey = getSydneyDayKey(log.created_at) || "unknown";
      const list = map.get(dayKey) ?? [];
      list.push(log);
      map.set(dayKey, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const totalCount = filtered.length;
  const completedCount = filtered.filter((l) => l.status === "succeeded").length;
  const attentionCount = filtered.filter((l) => l.status === "pending" || l.status === "failed").length;

  return (
    <div className="min-h-full bg-[#EEE9DA]">
      <SocialBanner image={socialAssets.headers.activity} />

      <div className="space-y-5 px-6 py-5 sm:px-8">
        <SocialPageHeader
          eyebrow="Social Media"
          title="Social media activity"
          right={
            <div className="flex items-center gap-6 border-l border-[#C9C3B4] pl-5">
              <div>
                <p className="hive-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#66685E]">
                  This period
                </p>
                <p className="hive-mono text-[22px] font-bold leading-tight text-[#22251F]">
                  {isLoading ? "—" : totalCount}
                </p>
                <p className="text-[11px] text-[#66685E]">Activities</p>
              </div>
              <div>
                <p className="hive-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-transparent">.</p>
                <p className="hive-mono text-[22px] font-bold leading-tight text-[#22251F]">
                  {isLoading ? "—" : completedCount}
                </p>
                <p className="text-[11px] text-[#66685E]">Completed</p>
              </div>
              <div>
                <p className="hive-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-transparent">.</p>
                <p className="hive-mono text-[22px] font-bold leading-tight text-[#22251F]">
                  {isLoading ? "—" : attentionCount}
                </p>
                <p className="text-[11px] text-[#66685E]">Awaiting / Failed</p>
              </div>
            </div>
          }
        />

        {error && (
          <SocialErrorState
            message={error instanceof Error ? error.message : "Could not load activity logs."}
            onRetry={() => void refetch()}
          />
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by employee"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="h-9 rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] px-3 text-[12.5px] font-medium text-[#22251F]"
          >
            <option value="all">All employees</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] px-3 text-[12.5px] font-medium text-[#22251F]"
          >
            <option value="all">All statuses</option>
            <option value="succeeded">Completed</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="info">Info</option>
          </select>

          <button
            type="button"
            aria-pressed={todayOnly}
            onClick={() => setTodayOnly((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border px-3 text-[12.5px] font-semibold transition ${
              todayOnly
                ? "border-[#405747] bg-[#405747] text-[#F5F1E5]"
                : "border-[#C9C3B4] bg-[#F5F1E5] text-[#22251F] hover:bg-[#EAE3D2]"
            }`}
          >
            <span>Today only</span>
          </button>

          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#66685E]" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search activity..."
              className="h-9 w-full rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5] pl-8 pr-3 text-[12.5px] text-[#22251F]"
            />
          </div>
        </div>

        {/* Grouped Activity Ledger */}
        <div className="overflow-x-auto rounded-[4px] border border-[#C9C3B4] bg-[#F5F1E5]">
          {isLoading ? (
            <div className="h-64 animate-pulse bg-[#EBE5D6]" />
          ) : grouped.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#66685E]">
              No matching Social Media activity recorded yet.
            </div>
          ) : (
            <div className="min-w-[680px]">
              <div className="grid grid-cols-[72px_104px_1fr_130px_140px_28px] gap-3 border-b border-[#C9C3B4] bg-[#D7D4C6] px-4 py-2 text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#35372F] hive-mono">
                <span>Time</span>
                <span>Employee</span>
                <span>Activity</span>
                <span>Entity</span>
                <span>Outcome</span>
                <span />
              </div>

              {grouped.map(([dayKey, rows], gIdx) => (
                <div key={dayKey}>
                  <div
                    className={`hive-mono border-b border-[#C9C3B4] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] ${
                      gIdx === 0
                        ? "bg-[#F2D38F] text-[#2C2210]"
                        : "bg-[#C9D1BC] text-[#213022]"
                    }`}
                  >
                    {getSydneyDayHeading(dayKey)}
                  </div>
                  <div className="divide-y divide-[#D6D0BF]">
                    {rows.map((log) => {
                      const empName =
                        (log.employee_id ? empById.get(log.employee_id) : undefined) ??
                        (log.actor_type === "human" ? "Human" : log.job_code ?? "System");
                      const isExpanded = expandedId === log.id;
                      return (
                        <div key={log.id}>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : log.id)}
                            className="grid w-full grid-cols-[72px_104px_1fr_130px_140px_28px] items-center gap-3 px-4 py-3 text-left text-[13px] transition hover:bg-[#EFEADF]"
                          >
                            <span className="hive-mono text-[12px] text-[#55574E]">
                              {formatSocialTime(log.created_at)}
                            </span>
                            <span className="inline-flex w-fit rounded-[3px] border border-[#C9C3B4] bg-[#E8E2D2] px-2 py-0.5 text-[11.5px] font-semibold text-[#22251F]">
                              {empName}
                            </span>
                            <span className="truncate text-[#22251F]">
                              {humanizeActivityAction(log.action, log.job_code)}
                            </span>
                            <span className="hive-mono truncate text-[11.5px] capitalize text-[#5D5F55]">
                              {log.entity_type.replaceAll("_", " ")}
                            </span>
                            <SocialStatusPill status={log.status} />
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-[#66685E]" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-[#66685E]" aria-hidden="true" />
                            )}
                          </button>
                          {isExpanded && (
                            <div className="border-t border-[#E2DCCB] bg-[#EBE5D6]/60 px-6 py-3 text-[11.5px] text-[#4C4E45]">
                              <p className="hive-mono mb-1 font-bold uppercase tracking-wider">Technical details</p>
                              <pre className="hive-mono overflow-x-auto whitespace-pre-wrap text-[11px]">
                                {JSON.stringify(
                                  {
                                    action: log.action,
                                    job_code: log.job_code,
                                    actor_type: log.actor_type,
                                    entity_id: log.entity_id,
                                    details: log.details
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
      </div>
    </div>
  );
}
