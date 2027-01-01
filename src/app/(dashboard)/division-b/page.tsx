"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Bot, Plus, RefreshCw } from "lucide-react";
import {
  DivBEmptyState,
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import { formatSydneyDate, formatSydneyDateTime } from "@/types/division-b";
import type { DivBOverviewData } from "@/modules/division-b/division-b.service";

export default function DivisionBOverviewPage() {
  const { data, isLoading, error, refetch, isFetching } = useQuery<DivBOverviewData>({
    queryKey: ["divb-overview"],
    queryFn: () => divBFetch<DivBOverviewData>("/api/ops/division-b/overview"),
    staleTime: 20_000
  });

  const actionMetrics = data
    ? [
        { label: "Active campaigns", value: data.counts.active_campaigns, href: "/division-b/campaigns" },
        { label: "Plans awaiting review", value: data.counts.plans_awaiting_review, href: "/human-review?division=division_b" },
        { label: "Shortage alerts", value: data.counts.insufficient_content_runs, href: "/human-review?division=division_b" },
        { label: "Posts awaiting approval", value: data.counts.posts_awaiting_review, href: "/division-b/content-studio?status=pending_review" },
        { label: "Newsletters awaiting approval", value: data.counts.newsletters_awaiting_review, href: "/division-b/newsletters?status=pending_review" },
        { label: "Revisions requested", value: data.counts.revisions_requested, href: "/division-b/activity" },
        { label: "Failed executions", value: data.counts.failed_items, href: "/division-b/activity?status=failed" }
      ]
    : [];

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Division B · Social Media &amp; Content
          </p>
          <h1 className="font-editorial mt-1 text-3xl font-medium tracking-tight text-foreground">
            Department Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Human-managed campaigns executed by Harper (B1), Lisa (B2–B3), and Olivia (B4–B5).
            Live publishing and sending remain disabled.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border bg-card px-3.5 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/division-b/campaigns/new"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--hr-forest)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--hr-forest-hover)]"
          >
            <Plus className="h-4 w-4" />
            New campaign
          </Link>
        </div>
      </div>

      {error && (
        <DivBErrorBanner message={error instanceof Error ? error.message : "Could not load overview."} onRetry={() => void refetch()} />
      )}

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border bg-card" />
          ))}
        </div>
      ) : data ? (
        <>
          <section aria-label="Operational queue">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {actionMetrics.map((m) => (
                <Link
                  key={m.label}
                  href={m.href}
                  className="group rounded-2xl border border-border/80 bg-card p-4 transition hover:border-foreground/30"
                >
                  <p className="text-xs font-medium text-muted-foreground">{m.label}</p>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="font-editorial text-3xl font-medium tabular-nums text-foreground">
                      {m.value}
                    </span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section className="grid gap-6 lg:grid-cols-5">
            <div className="space-y-4 lg:col-span-3">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-xl font-medium">Plans Awaiting Action</h2>
                <Link href="/division-b/campaigns" className="text-xs font-semibold text-[var(--hr-forest)] hover:underline dark:text-emerald-400">
                  View all campaigns
                </Link>
              </div>
              {data.pending_plans.length === 0 ? (
                <DivBEmptyState
                  title="No plans waiting for review"
                  description="When Harper (B1) or Olivia (B4) submits a campaign plan or reports a shortage, it will appear here."
                />
              ) : (
                <div className="divide-y rounded-2xl border bg-card">
                  {data.pending_plans.map((run) => (
                    <Link
                      key={run.id}
                      href={`/division-b/campaigns/${run.campaign_id}/runs/${run.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 transition hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{run.campaign_name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Plan v{run.plan_version} · {formatSydneyDate(run.coverage_start)} – {formatSydneyDate(run.coverage_end)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <DivBStatusBadge status={run.status} />
                        <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-xl font-medium">AI Employees</h2>
                <Link href="/division-b/employees" className="text-xs font-semibold text-[var(--hr-forest)] hover:underline dark:text-emerald-400">
                  Details
                </Link>
              </div>
              <div className="space-y-3">
                {data.employees.map((emp) => (
                  <div key={emp.id} className="rounded-2xl border bg-card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-9 w-9 place-items-center rounded-xl bg-muted text-foreground">
                          <Bot className="h-4 w-4" />
                        </span>
                        <div>
                          <p className="font-semibold leading-tight text-foreground">{emp.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {emp.role} · {emp.assigned_jobs.join(", ")}
                          </p>
                        </div>
                      </div>
                      <DivBStatusBadge status={emp.status} />
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">
                      {emp.latest_activity
                        ? `Last: ${emp.latest_activity.action.replaceAll("_", " ")} (${formatSydneyDateTime(emp.latest_activity.created_at)})`
                        : "No recorded activity yet."}
                    </p>
                    {emp.failed_count > 0 && (
                      <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                        {emp.failed_count} failed execution{emp.failed_count === 1 ? "" : "s"} in recent logs
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-medium">Recent Activity</h2>
              <Link href="/division-b/activity" className="text-xs font-semibold text-[var(--hr-forest)] hover:underline dark:text-emerald-400">
                Full timeline
              </Link>
            </div>
            {data.recent_activity.length === 0 ? (
              <DivBEmptyState
                title="No activity recorded yet"
                description="Campaign creations, agent executions, human approvals, and Gmail notifications are logged immutably here."
              />
            ) : (
              <div className="overflow-x-auto rounded-2xl border bg-card">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Time (Sydney)</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Entity</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.recent_activity.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/20">
                        <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                          {formatSydneyDateTime(log.created_at)}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium">
                          {log.job_code ? `${log.job_code} · ${log.actor_type}` : log.actor_type}
                        </td>
                        <td className="px-4 py-3 capitalize">{log.action.replaceAll("_", " ")}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {log.entity_type}
                          {log.entity_version != null ? ` v${log.entity_version}` : ""}
                        </td>
                        <td className="px-4 py-3">
                          <DivBStatusBadge status={log.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
