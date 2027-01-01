"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Download } from "lucide-react";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import {
  DispatchEmptyState,
  DispatchErrorState,
  DispatchStatusLabel
} from "@/components/dispatch/shared/DispatchStates";
import { hiveHeaders } from "@/lib/hive/assets";
import {
  formatDispatchTime,
  getDivisionAEmployeeForStatus
} from "@/lib/hive/status-mapping";
import type { DivBActivityLogRecord } from "@/types/division-b";

interface UnifiedActivityRow {
  id: string;
  timestamp: string;
  department: "Website & Content" | "Social Media";
  employee: string;
  outcome: string;
  status: string;
  href?: string;
  raw?: Record<string, unknown>;
}

function groupLabelForDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "Earlier";
  const fmt = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
  const now = new Date();
  if (fmt(dt) === fmt(now)) return `Today · ${dt.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "Australia/Sydney" }).toUpperCase()}`;
  const yest = new Date(now.getTime() - 86_400_000);
  if (fmt(dt) === fmt(yest)) return `Yesterday · ${dt.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "Australia/Sydney" }).toUpperCase()}`;
  return dt.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Sydney" }).toUpperCase();
}

export default function ActivityLogbookPage() {
  const [deptFilter, setDeptFilter] = useState("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: divAData, isLoading, error, refetch } = useQuery<{
    recent_content: Array<{
      id: string;
      type: string;
      title: string;
      workflow_status: string;
      updated_at: string;
      href: string;
    }>;
  }>({
    queryKey: ["activity-diva"],
    queryFn: async () => {
      const res = await fetch("/api/ops/workflow/summary", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message ?? "Failed to load activity.");
      return json.data;
    }
  });

  const { data: divBData } = useQuery<{ logs: DivBActivityLogRecord[] }>({
    queryKey: ["activity-divb"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/activity?limit=50", { cache: "no-store" });
      if (!res.ok) return { logs: [] };
      const json = await res.json();
      return json.success ? json.data : { logs: [] };
    },
    retry: false
  });

  const entries = useMemo<UnifiedActivityRow[]>(() => {
    const rows: UnifiedActivityRow[] = [
      ...(divAData?.recent_content ?? []).map((r) => ({
        id: `a-${r.type}-${r.id}`,
        timestamp: r.updated_at,
        department: "Website & Content" as const,
        employee: getDivisionAEmployeeForStatus(r.workflow_status) || "System",
        outcome: `${r.title} (${r.type})`,
        status: r.workflow_status,
        href: r.href
      })),
      ...(divBData?.logs ?? []).map((l) => ({
        id: `b-${l.id}`,
        timestamp: l.created_at,
        department: "Social Media" as const,
        employee: l.job_code ?? l.actor_type,
        outcome: `${l.action.replaceAll("_", " ")} on ${l.entity_type}${l.entity_version != null ? ` v${l.entity_version}` : ""}`,
        status: l.status,
        raw: l.details
      }))
    ];
    return rows
      .filter((r) => deptFilter === "all" || r.department === deptFilter)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [deptFilter, divAData?.recent_content, divBData?.logs]);

  const grouped = useMemo(() => {
    const map = new Map<string, UnifiedActivityRow[]>();
    for (const row of entries) {
      const key = groupLabelForDate(row.timestamp);
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [entries]);

  function exportCsv() {
    const header = "timestamp,department,employee,outcome,status\n";
    const lines = entries.map((e) =>
      [e.timestamp, e.department, e.employee, `"${e.outcome.replaceAll('"', '""')}"`, e.status].join(",")
    );
    const blob = new Blob([header + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hive-activity-log.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-full">
      <DispatchHeader variant="ribbon" image={hiveHeaders.activity} backgroundPosition="center center" />

      <div className="space-y-6 px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hive-rule)] pb-4">
          <div className="flex flex-wrap items-baseline gap-4">
            <h1 className="hive-serif text-[32px] font-bold italic tracking-[-0.02em]">Activity</h1>
            <p className="hive-mono text-[10px] uppercase tracking-[0.14em] text-[var(--hive-muted)]">
              A chronological log of key work across your AI newsroom.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="h-9 rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] px-3 text-xs font-medium"
            >
              <option value="all">All departments</option>
              <option value="Website & Content">Website &amp; Content</option>
              <option value="Social Media">Social Media</option>
            </select>
            <button type="button" onClick={exportCsv} disabled={entries.length === 0} className="hive-btn-olive !min-h-[36px] !px-3.5 !text-xs">
              <Download className="h-3.5 w-3.5" /> Export log
            </button>
          </div>
        </div>

        <p className="text-xs text-[var(--hive-muted)]">
          Website &amp; Content entries are derived from latest record updates (since legacy <code className="hive-mono">public.audit_logs</code> was retired). Division B entries stream from immutable <code className="hive-mono">social_media.activity_logs</code> once migrated.
        </p>

        {error && (
          <DispatchErrorState
            message={error instanceof Error ? error.message : "Could not load activity log."}
            onRetry={() => void refetch()}
          />
        )}

        {isLoading ? (
          <div className="hive-card h-64 animate-pulse" />
        ) : grouped.length === 0 ? (
          <DispatchEmptyState
            showTray
            title="No activity recorded yet"
            description="Recent updates across departments will appear in chronological order here."
          />
        ) : (
          <div className="space-y-6">
            {grouped.map(([dayLabel, rows]) => (
              <section key={dayLabel} className="space-y-0">
                <p className="hive-mono bg-[#C9CEBD] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#223326]">
                  {dayLabel}
                </p>
                <div className="divide-y divide-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)]">
                  {rows.map((row) => {
                    const isOpen = expandedId === row.id;
                    return (
                      <div key={row.id}>
                        <div className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-sm sm:grid-cols-[84px_110px_140px_minmax(0,1fr)_auto_28px]">
                          <span className="hive-mono text-xs text-[var(--hive-muted)]">
                            {formatDispatchTime(row.timestamp)}
                          </span>
                          <span className="hidden font-bold text-[var(--hive-text)] sm:block">
                            {row.employee}
                          </span>
                          <span className="hidden sm:block">
                            <span className="rounded-[2px] border border-[var(--hive-rule-soft)] bg-[#E3DAC6] px-2 py-0.5 text-[11px] font-medium">
                              {row.department}
                            </span>
                          </span>
                          <span className="min-w-0 truncate text-[13px] text-[var(--hive-text)]">
                            {row.href ? (
                              <Link href={row.href} className="hover:underline">
                                {row.outcome}
                              </Link>
                            ) : (
                              row.outcome
                            )}
                          </span>
                          <DispatchStatusLabel status={row.status} />
                          <button
                            type="button"
                            aria-label="Toggle technical details"
                            onClick={() => setExpandedId(isOpen ? null : row.id)}
                            className="hidden place-items-center text-[var(--hive-muted)] hover:text-[var(--hive-text)] sm:grid"
                          >
                            {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </button>
                        </div>
                        {isOpen && (
                          <div className="border-t border-[var(--hive-rule-soft)] bg-[#EDE6D8] px-4 py-3 text-xs">
                            <p className="hive-mono text-[10px] uppercase tracking-wider text-[var(--hive-muted)]">
                              Technical details
                            </p>
                            <pre className="hive-mono mt-1.5 overflow-x-auto text-[11px] text-[var(--hive-text)]">
                              {JSON.stringify(row.raw ?? { id: row.id, department: row.department, timestamp: row.timestamp }, null, 2)}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
