"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  DivBEmptyState,
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  formatSydneyDateTime,
  type DivBActivityLogRecord,
  type DivBEmployeeRecord
} from "@/types/division-b";

function ActivityLogsInner() {
  const searchParams = useSearchParams();
  const [employeeId, setEmployeeId] = useState(searchParams.get("employee_id") || "all");
  const [jobCode, setJobCode] = useState("all");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "all");
  const [actionFilter, setActionFilter] = useState("all");

  const { data: empData } = useQuery<{ employees: DivBEmployeeRecord[] }>({
    queryKey: ["divb-employees"],
    queryFn: () => divBFetch("/api/ops/division-b/employees")
  });

  const { data, isLoading, error, refetch } = useQuery<{ logs: DivBActivityLogRecord[] }>({
    queryKey: ["divb-activity", employeeId, jobCode, statusFilter, actionFilter],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (employeeId !== "all") sp.set("employee_id", employeeId);
      if (jobCode !== "all") sp.set("job_code", jobCode);
      if (statusFilter !== "all") sp.set("status", statusFilter);
      if (actionFilter !== "all") sp.set("action", actionFilter);
      return divBFetch(`/api/ops/division-b/activity?${sp.toString()}`);
    }
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="border-b border-border/70 pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Division B · Immutable Audit</p>
        <h1 className="font-editorial mt-1 text-3xl font-medium">Activity Logs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Append-only operational timeline covering executions, approvals, revision snapshots, errors, and Gmail notification confirmations.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
          <option value="all">All employees</option>
          {(empData?.employees ?? []).map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>
        <select value={jobCode} onChange={(e) => setJobCode(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
          <option value="all">All jobs</option>
          {["B1", "B2", "B3", "B4", "B5"].map((j) => (
            <option key={j} value={j}>{j}</option>
          ))}
        </select>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
          <option value="all">All actions</option>
          <option value="execution_started">Execution started</option>
          <option value="execution_failed">Execution failed</option>
          <option value="plan_submitted">Plan submitted</option>
          <option value="plan_approved">Plan approved</option>
          <option value="plan_revision_requested">Plan revision requested</option>
          <option value="content_created">Content created</option>
          <option value="content_revised">Content revised</option>
          <option value="content_approved">Content approved</option>
          <option value="content_revision_requested">Content revision requested</option>
          <option value="notification_requested">Notification requested</option>
          <option value="notification_sent">Notification sent</option>
          <option value="notification_failed">Notification failed</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
          <option value="all">All statuses</option>
          <option value="succeeded">Succeeded</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="info">Info</option>
          <option value="skipped">Skipped</option>
        </select>
      </div>

      {error && (
        <DivBErrorBanner message={error instanceof Error ? error.message : "Could not load activity logs."} onRetry={() => void refetch()} />
      )}

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl border bg-card" />
      ) : !data || data.logs.length === 0 ? (
        <DivBEmptyState
          title="No matching activity logs"
          description="Events appear here automatically as campaigns are created, claimed, reviewed, and notified."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Time (Sydney)</th>
                <th className="px-4 py-3">Job / Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.logs.map((log) => (
                <tr key={log.id} className="align-top hover:bg-muted/20">
                  <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                    {formatSydneyDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">
                    {log.job_code ? `${log.job_code} · ` : ""}
                    {log.actor_type}
                  </td>
                  <td className="px-4 py-3 capitalize font-medium">{log.action.replaceAll("_", " ")}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {log.entity_type}
                    {log.entity_version != null ? ` v${log.entity_version}` : ""}
                  </td>
                  <td className="px-4 py-3">
                    <DivBStatusBadge status={log.status} />
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-xs text-muted-foreground">
                    {String(
                      log.details.error_message ??
                        log.details.feedback ??
                        log.details.subject ??
                        log.details.provider_message_id ??
                        "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function ActivityLogsPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border bg-card" />}>
      <ActivityLogsInner />
    </Suspense>
  );
}
