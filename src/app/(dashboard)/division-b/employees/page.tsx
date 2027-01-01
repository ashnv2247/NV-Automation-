"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bot } from "lucide-react";
import {
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  formatSydneyDateTime,
  type DivBActivityLogRecord,
  type DivBEmployeeRecord
} from "@/types/division-b";

type EmployeeRow = DivBEmployeeRecord & {
  total_recent_logs: number;
  failed_recent_logs: number;
  latest_activity: DivBActivityLogRecord | null;
};

export default function EmployeesPage() {
  const { data, isLoading, error, refetch } = useQuery<{ employees: EmployeeRow[] }>({
    queryKey: ["divb-employees"],
    queryFn: () => divBFetch("/api/ops/division-b/employees")
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="border-b border-border/70 pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Division B</p>
        <h1 className="font-editorial mt-1 text-3xl font-medium">AI Employees</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Directory of Division B specialist employees. Skills and scheduled execution live in Gemini — Hive shows metadata and recorded activity only.
        </p>
      </div>

      {error && (
        <DivBErrorBanner message={error instanceof Error ? error.message : "Could not load employees."} onRetry={() => void refetch()} />
      )}

      {isLoading ? (
        <div className="grid gap-5 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl border bg-card" />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {(data?.employees ?? []).map((emp) => {
            const jobRefs = Object.entries(emp.gemini_job_references ?? {});
            return (
              <div key={emp.id} className="flex flex-col rounded-2xl border bg-card p-6">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-muted">
                      <Bot className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="font-editorial text-xl font-medium leading-tight">{emp.name}</h2>
                      <p className="text-xs text-muted-foreground">{emp.role}</p>
                    </div>
                  </div>
                  <DivBStatusBadge status={emp.status} />
                </div>

                {emp.description && <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{emp.description}</p>}

                <div className="mt-4 space-y-3 border-t pt-4 text-xs">
                  <div>
                    <p className="font-semibold uppercase tracking-wider text-muted-foreground">Assigned Jobs</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {emp.assigned_jobs.map((job) => (
                        <span key={job} className="rounded-full bg-muted px-2.5 py-0.5 font-semibold text-foreground">
                          {job}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="font-semibold uppercase tracking-wider text-muted-foreground">Skill Metadata</p>
                    <ul className="mt-1.5 list-disc pl-4 space-y-0.5 text-muted-foreground">
                      {emp.skills.map((s, i) => (
                        <li key={i}>{s.name}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="font-semibold uppercase tracking-wider text-muted-foreground">Gemini Task References</p>
                    {jobRefs.length === 0 ? (
                      <p className="mt-1 text-muted-foreground">Not linked yet — awaiting verified Gemini task IDs.</p>
                    ) : (
                      <ul className="mt-1 space-y-0.5 font-mono text-[11px] text-muted-foreground">
                        {jobRefs.map(([k, v]) => (
                          <li key={k}>{k}: {v}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="mt-auto border-t pt-4 text-xs text-muted-foreground">
                  <p>
                    {emp.latest_activity
                      ? `Last: ${emp.latest_activity.action.replaceAll("_", " ")} (${formatSydneyDateTime(emp.latest_activity.created_at)})`
                      : "No recorded executions yet."}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="tabular-nums">
                      {emp.total_recent_logs} logs ·{" "}
                      <span className={emp.failed_recent_logs > 0 ? "font-semibold text-rose-700 dark:text-rose-300" : ""}>
                        {emp.failed_recent_logs} failed
                      </span>
                    </span>
                    <Link
                      href={`/division-b/activity?employee_id=${emp.id}`}
                      className="font-semibold text-[var(--hr-forest)] hover:underline dark:text-emerald-400"
                    >
                      View logs
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
