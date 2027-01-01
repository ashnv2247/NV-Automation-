"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  ContactRound,
  Megaphone,
  Radio,
  RefreshCw,
  Send,
  Tag,
  UserRoundSearch,
  XCircle
} from "lucide-react";
import { WorkflowStatusBadge } from "@/components/ui/workflow-status-badge";
import { useWorkflowRealtime } from "@/hooks/use-workflow-realtime";
import {
  CanonicalContentType,
  UnifiedWorkflowStatus,
  WORKFLOW_STATES
} from "@/modules/canonical/workflow-contract";

interface TypeCounts {
  total: number;
  event: number;
  business: number;
  offer: number;
}

interface WorkflowSummaryPayload {
  operator: { name: string; role: string };
  schema_mode: "workflow_status" | "compatibility_adapter";
  ambiguous_count: number;
  total_records: number;
  by_type: Record<CanonicalContentType, number>;
  groups: Array<{
    key: string;
    label: string;
    description: string;
    totals: TypeCounts;
    states: Array<{
      value: UnifiedWorkflowStatus;
      label: string;
      responsible_agent: string;
      counts: TypeCounts;
    }>;
  }>;
  rejected_records: Array<{
    id: string;
    type: CanonicalContentType;
    title: string;
    suburb: string | null;
    reason: string | null;
    updated_at: string;
    href: string;
  }>;
  failed_publishes: Array<{
    id: string;
    type: CanonicalContentType;
    title: string;
    suburb: string | null;
    error: string;
    updated_at: string;
    href: string;
  }>;
  recent_content: Array<{
    id: string;
    type: CanonicalContentType;
    title: string;
    suburb: string | null;
    workflow_status: UnifiedWorkflowStatus;
    responsible_agent: string;
    updated_at: string;
    href: string;
  }>;
  outreach_counts: {
    leads: number;
    contacts: number;
    campaigns: number;
    ready_campaigns: number;
  };
}

function formatDateAu(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

export default function DashboardPage() {
  const queryKeys = useMemo(() => [["workflow-summary"]], []);
  const syncState = useWorkflowRealtime(queryKeys, 30_000);

  const { data, isLoading, error, refetch, isFetching } = useQuery<WorkflowSummaryPayload>({
    queryKey: ["workflow-summary"],
    queryFn: async () => {
      const res = await fetch("/api/ops/workflow/summary", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message ?? "Unable to load workflow overview.");
      }
      return json.data;
    }
  });

  const firstName = data?.operator.name.split(" ")[0] ?? "there";

  return (
    <div className="space-y-6 pb-6">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              A-Series Operations Overview
            </p>
            <span
              title={
                syncState === "live"
                  ? "Connected to Supabase Realtime"
                  : "Polling every 30s (Realtime fallback)"
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                syncState === "live"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "border-border bg-muted/60 text-muted-foreground"
              }`}
            >
              <Radio className={`h-3 w-3 ${syncState === "live" ? "animate-pulse" : ""}`} />
              <span>{syncState === "live" ? "Live" : "Auto-refresh"}</span>
            </span>
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-foreground sm:text-[36px]">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Unified workflow status across Events, Businesses, and Offers — from A1–A3 research to website publishing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/human-review"
            className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-xs font-semibold text-white hover:bg-ink/90"
          >
            <span>Open Human Review</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2.5 text-xs font-medium text-foreground shadow-sm hover:bg-muted disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error.message}
        </div>
      )}

      {/* Content Totals Bar */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border bg-card p-5 shadow-sm">
          <p className="text-xs font-medium text-muted-foreground">Total A-Series Records</p>
          <strong className="mt-2 block text-3xl font-semibold tabular-nums">
            {isLoading ? "—" : (data?.total_records ?? 0).toLocaleString("en-AU")}
          </strong>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {data?.schema_mode === "workflow_status"
              ? "Source: authoritative workflow_status"
              : "Source: compatibility adapter (pre-cutover)"}
          </p>
        </div>

        <Link href="/events" className="group rounded-2xl border bg-card p-5 shadow-sm transition-colors hover:border-primary/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Events</span>
            <CalendarDays className="h-4 w-4 text-primary" />
          </div>
          <strong className="mt-2 block text-3xl font-semibold tabular-nums">
            {isLoading ? "—" : (data?.by_type.event ?? 0).toLocaleString("en-AU")}
          </strong>
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-primary">
            A1 — Event Research <ArrowUpRight className="h-3 w-3" />
          </span>
        </Link>

        <Link href="/businesses" className="group rounded-2xl border bg-card p-5 shadow-sm transition-colors hover:border-primary/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Businesses</span>
            <Building2 className="h-4 w-4 text-sky-600" />
          </div>
          <strong className="mt-2 block text-3xl font-semibold tabular-nums">
            {isLoading ? "—" : (data?.by_type.business ?? 0).toLocaleString("en-AU")}
          </strong>
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-primary">
            A2 — Business Research <ArrowUpRight className="h-3 w-3" />
          </span>
        </Link>

        <Link href="/offers" className="group rounded-2xl border bg-card p-5 shadow-sm transition-colors hover:border-primary/40">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Offers</span>
            <Tag className="h-4 w-4 text-emerald-600" />
          </div>
          <strong className="mt-2 block text-3xl font-semibold tabular-nums">
            {isLoading ? "—" : (data?.by_type.offer ?? 0).toLocaleString("en-AU")}
          </strong>
          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground group-hover:text-primary">
            A3 — Offer Research <ArrowUpRight className="h-3 w-3" />
          </span>
        </Link>
      </div>

      {/* 6 Logical Workflow Groups */}
      <section aria-label="Unified workflow stages" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">Workflow Progression</h2>
          {data && data.ambiguous_count > 0 && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
              {data.ambiguous_count} legacy record(s) mapped safely
            </span>
          )}
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-44 animate-pulse rounded-2xl border bg-muted/40" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(data?.groups ?? []).map((group) => (
              <div
                key={group.key}
                className="flex flex-col rounded-2xl border bg-card p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2 pb-3 border-b">
                  <div>
                    <h3 className="text-sm font-semibold">{group.label}</h3>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{group.description}</p>
                  </div>
                  <span className="text-2xl font-semibold tabular-nums leading-none">
                    {group.totals.total}
                  </span>
                </div>

                <div className="mt-3 space-y-2 flex-1">
                  {group.states.map((st) => (
                    <Link
                      key={st.value}
                      href={`/events?workflow_status=${st.value}`}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-muted/70"
                    >
                      <div className="min-w-0">
                        <WorkflowStatusBadge status={st.value} />
                        <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                          {st.responsible_agent}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="text-[11px] text-muted-foreground">
                          {st.counts.event}E · {st.counts.business}B · {st.counts.offer}O
                        </span>
                        <strong className="min-w-7 text-right text-sm font-semibold">
                          {st.counts.total}
                        </strong>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Attention Panels: Failed Publishes & Rejected Reasons */}
      {((data?.failed_publishes.length ?? 0) > 0 || (data?.rejected_records.length ?? 0) > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {(data?.failed_publishes.length ?? 0) > 0 && (
            <section className="rounded-2xl border border-rose-200/80 bg-card p-5 shadow-sm dark:border-rose-800/50">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-300">
                <AlertCircle className="h-4 w-4" />
                <span>Publishing Failed ({data?.failed_publishes.length})</span>
              </div>
              <div className="mt-3 divide-y">
                {data?.failed_publishes.map((item) => (
                  <Link
                    key={`${item.type}-${item.id}`}
                    href={item.href}
                    className="block py-2.5 text-xs hover:text-primary"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="truncate">{item.title}</strong>
                      <span className="capitalize text-muted-foreground">{item.type}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-rose-700 dark:text-rose-300">{item.error}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {(data?.rejected_records.length ?? 0) > 0 && (
            <section className="rounded-2xl border bg-card p-5 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <XCircle className="h-4 w-4 text-rose-600" />
                <span>Recently Rejected ({data?.rejected_records.length})</span>
              </div>
              <div className="mt-3 divide-y">
                {data?.rejected_records.map((item) => (
                  <Link
                    key={`${item.type}-${item.id}`}
                    href={item.href}
                    className="block py-2.5 text-xs hover:text-primary"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="truncate">{item.title}</strong>
                      <span className="capitalize text-muted-foreground">{item.type}</span>
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      {item.reason || "No rejection reason recorded."}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Recent Content Activity */}
      <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Recent Content Updates</h2>
            <p className="text-xs text-muted-foreground">Latest database updates across Events, Businesses, and Offers</p>
          </div>
          <Link href="/events" className="text-xs font-medium text-primary hover:underline">
            View all →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Title</th>
                <th className="py-2 pr-3 font-medium">Category</th>
                <th className="py-2 pr-3 font-medium">Suburb</th>
                <th className="py-2 pr-3 font-medium">Workflow Stage</th>
                <th className="py-2 pr-3 font-medium">Responsible</th>
                <th className="py-2 font-medium text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(data?.recent_content ?? []).map((row) => (
                <tr key={`${row.type}-${row.id}`} className="transition-colors hover:bg-muted/40">
                  <td className="py-2.5 pr-3 font-medium">
                    <Link href={row.href} className="hover:text-primary hover:underline">
                      {row.title}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3 capitalize text-muted-foreground">{row.type}</td>
                  <td className="py-2.5 pr-3 text-muted-foreground">{row.suburb || "—"}</td>
                  <td className="py-2.5 pr-3">
                    <WorkflowStatusBadge status={row.workflow_status} />
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground">
                    {WORKFLOW_STATES[row.workflow_status].responsibleLabel}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-muted-foreground">
                    {formatDateAu(row.updated_at)}
                  </td>
                </tr>
              ))}
              {!isLoading && (data?.recent_content.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">
                    No content records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Outreach Quick Summary (preserved) */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/leads" className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3.5 text-xs hover:border-primary/40">
          <span className="flex items-center gap-2 text-muted-foreground"><UserRoundSearch className="h-4 w-4 text-primary" /> Leads</span>
          <strong className="text-base tabular-nums">{data?.outreach_counts.leads ?? 0}</strong>
        </Link>
        <Link href="/contacts" className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3.5 text-xs hover:border-primary/40">
          <span className="flex items-center gap-2 text-muted-foreground"><ContactRound className="h-4 w-4 text-sky-600" /> Contacts</span>
          <strong className="text-base tabular-nums">{data?.outreach_counts.contacts ?? 0}</strong>
        </Link>
        <Link href="/outreach/campaigns" className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3.5 text-xs hover:border-primary/40">
          <span className="flex items-center gap-2 text-muted-foreground"><Megaphone className="h-4 w-4 text-violet-600" /> Campaigns</span>
          <strong className="text-base tabular-nums">{data?.outreach_counts.campaigns ?? 0}</strong>
        </Link>
        <Link href="/outreach/campaigns" className="flex items-center justify-between rounded-2xl border bg-card px-4 py-3.5 text-xs hover:border-primary/40">
          <span className="flex items-center gap-2 text-muted-foreground"><Send className="h-4 w-4 text-emerald-600" /> Ready Campaigns</span>
          <strong className="text-base tabular-nums">{data?.outreach_counts.ready_campaigns ?? 0}</strong>
        </Link>
      </section>
    </div>
  );
}
