"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import { DispatchStatusLabel } from "@/components/dispatch/shared/DispatchStates";
import { hiveHeaders } from "@/lib/hive/assets";
import { formatDispatchRelativeUpdated } from "@/lib/hive/status-mapping";
import type { DivBActivityLogRecord, DivBEmployeeRecord } from "@/types/division-b";

interface DivAEmployeeRow {
  initial: string;
  name: string;
  subtitle: string;
  jobs: string;
  responsibility: string;
  queueCount: number | null;
  href: string;
}

interface WorkflowSummaryLite {
  groups: Array<{ key: string; totals: { total: number } }>;
}

type DivBEmpRow = DivBEmployeeRecord & {
  latest_activity: DivBActivityLogRecord | null;
  failed_recent_logs: number;
};

export default function AIEmployeesPage() {
  const { data: wf } = useQuery<WorkflowSummaryLite>({
    queryKey: ["ai-emp-wf"],
    queryFn: async () => {
      const res = await fetch("/api/ops/workflow/summary", { cache: "no-store" });
      const json = await res.json();
      return json.success ? json.data : { groups: [] };
    }
  });

  const { data: divBData, error: divBError } = useQuery<{ employees: DivBEmpRow[] }>({
    queryKey: ["ai-emp-divb"],
    queryFn: async () => {
      const res = await fetch("/api/ops/division-b/employees", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message ?? "Division B schema not connected.");
      return json.data;
    },
    retry: false
  });

  const groupTotal = (key: string) => {
    if (!wf) return null;
    return wf.groups.find((g) => g.key === key)?.totals.total ?? 0;
  };

  const divAEmployees: DivAEmployeeRow[] = [
    {
      initial: "L",
      name: "Liam",
      subtitle: "Events & Content Screening",
      jobs: "A1 · A4",
      responsibility: "Events research & screening",
      queueCount: groupTotal("research_screening"),
      href: "/website-content?stage=research"
    },
    {
      initial: "N",
      name: "Noah",
      subtitle: "Businesses & Content Preparation",
      jobs: "A2 · A5",
      responsibility: "Business research & preparation",
      queueCount: groupTotal("preparation"),
      href: "/website-content?stage=preparation"
    },
    {
      initial: "E",
      name: "Ethan",
      subtitle: "Offers, QA & Notifications",
      jobs: "A3 · A6 · A7",
      responsibility: "Offers, quality checks & review coordination",
      queueCount: groupTotal("quality_assurance"),
      href: "/website-content?stage=qa"
    }
  ];

  const divBEmployees = divBData?.employees ?? [];
  const totalCount = 3 + divBEmployees.length + 2;

  return (
    <div className="min-h-full">
      <DispatchHeader variant="ribbon" image={hiveHeaders.aiEmployees} backgroundPosition="center center" />

      <div className="space-y-6 px-6 py-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hive-rule)] pb-4">
          <div className="flex flex-wrap items-baseline gap-4">
            <h1 className="hive-serif text-[32px] font-bold italic tracking-[-0.02em]">
              AI Employees
            </h1>
            <p className="hive-mono text-[10px] uppercase tracking-[0.14em] text-[var(--hive-muted)]">
              Assign, monitor &amp; coordinate your AI newsroom team.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="hive-mono rounded-[3px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] px-3 py-1.5 text-[11px] font-semibold">
              {totalCount} employees
            </span>
            <span className="hive-mono rounded-[3px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] px-3 py-1.5 text-[11px] font-semibold">
              3 departments
            </span>
            <Link href="/agents" className="hive-btn-olive !min-h-[36px] !px-3.5 !text-xs">
              Muse agents
            </Link>
          </div>
        </div>

        {/* 3-Department Staff Assignment Board */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Division A */}
          <section className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between bg-[var(--hive-olive)] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[#F6F0E5]">
              <span>Website &amp; Content</span>
              <span className="hive-mono">3</span>
            </div>
            <p className="text-[11px] text-[var(--hive-muted)]">
              Research, screen, prepare, and verify local content. External Gemini schedule telemetry is not directly exposed to Hive.
            </p>
            <div className="divide-y divide-[var(--hive-rule-soft)] border-y border-[var(--hive-rule)] bg-[var(--hive-paper-light)]">
              {divAEmployees.map((emp) => (
                <Link
                  key={emp.name}
                  href={emp.href}
                  className="flex items-center gap-3 px-3.5 py-3.5 transition hover:bg-[#EDE6D8]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[3px] bg-[var(--hive-olive)] font-bold text-[#F6F0E5]">
                    {emp.initial}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className="font-bold text-[var(--hive-text)]">{emp.name}</p>
                      <span className="hive-mono text-[10px] text-[var(--hive-muted)]">{emp.jobs}</span>
                    </div>
                    <p className="truncate text-xs text-[var(--hive-muted)]">{emp.responsibility}</p>
                  </div>
                  <div className="text-right">
                    <p className="hive-mono text-sm font-bold text-[var(--hive-text)]">
                      {emp.queueCount ?? "—"}
                    </p>
                    <p className="hive-mono text-[9px] uppercase text-[var(--hive-muted)]">In queue</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--hive-muted)]" />
                </Link>
              ))}
            </div>
          </section>

          {/* Division B */}
          <section className="space-y-3 lg:col-span-4 lg:border-x lg:border-[var(--hive-rule-soft)] lg:px-5">
            <div className="flex items-center justify-between bg-[var(--hive-olive)] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[#F6F0E5]">
              <span>Social Media</span>
              <span className="hive-mono">{divBEmployees.length || "—"}</span>
            </div>
            <p className="text-[11px] text-[var(--hive-muted)]">
              Create campaigns, posts, and newsletters from approved Division A content.
            </p>
            {divBError || divBEmployees.length === 0 ? (
              <div className="hive-card p-4 text-xs text-[var(--hive-muted)] space-y-2">
                <p>Division B employee records load from <code className="hive-mono">social_media.employees</code> once migrations 0014–0016 are applied.</p>
                <Link href="/division-b/employees" className="inline-block font-semibold text-[var(--hive-olive)] hover:underline">
                  Open Division B Employees →
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[var(--hive-rule-soft)] border-y border-[var(--hive-rule)] bg-[var(--hive-paper-light)]">
                {divBEmployees.map((emp) => (
                  <Link
                    key={emp.id}
                    href={`/division-b/activity?employee_id=${emp.id}`}
                    className="flex items-center gap-3 px-3.5 py-3.5 transition hover:bg-[#EDE6D8]"
                  >
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[3px] bg-[var(--hive-brass)] font-bold text-[#F6F0E5]">
                      {emp.name[0]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <p className="font-bold text-[var(--hive-text)]">{emp.name}</p>
                        <span className="hive-mono text-[10px] text-[var(--hive-muted)]">
                          {emp.assigned_jobs.join(" · ")}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[var(--hive-muted)]">{emp.role}</p>
                      <p className="hive-mono mt-0.5 text-[10px] text-[var(--hive-muted)]">
                        {emp.latest_activity
                          ? formatDispatchRelativeUpdated(emp.latest_activity.created_at)
                          : "No activity recorded yet"}
                      </p>
                    </div>
                    <DispatchStatusLabel status={emp.status} />
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Division C */}
          <section className="space-y-3 lg:col-span-3">
            <div className="flex items-center justify-between bg-[var(--hive-olive)] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-[#F6F0E5]">
              <span>Outreach</span>
              <span className="hive-mono">2</span>
            </div>
            <p className="text-[11px] text-[var(--hive-muted)]">
              Build local relationships and follow up on opportunities. Live telemetry unavailable.
            </p>
            <div className="divide-y divide-[var(--hive-rule-soft)] border-y border-[var(--hive-rule)] bg-[var(--hive-paper-light)]">
              {[
                { initial: "T", name: "Theo", role: "Lead generation & initial outreach" },
                { initial: "O", name: "Ollie", role: "Relationships & follow-ups" }
              ].map((emp) => (
                <Link
                  key={emp.name}
                  href="/outreach"
                  className="flex items-center gap-3 px-3.5 py-3.5 transition hover:bg-[#EDE6D8]"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[3px] bg-[var(--hive-olive)] font-bold text-[#F6F0E5]">
                    {emp.initial}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-[var(--hive-text)]">{emp.name}</p>
                    <p className="text-xs text-[var(--hive-muted)]">{emp.role}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--hive-muted)]" />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
