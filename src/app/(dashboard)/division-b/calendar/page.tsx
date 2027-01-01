"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import {
  DivBEmptyState,
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  formatSydneyDateTime,
  type DivBNewsletterRecord,
  type DivBPostRecord
} from "@/types/division-b";

type CalPost = DivBPostRecord & { campaign_name: string };
type CalNl = DivBNewsletterRecord & { campaign_name: string };

export default function ContentCalendarPage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");

  const { data, isLoading, error, refetch } = useQuery<{
    posts: CalPost[];
    newsletters: CalNl[];
  }>({
    queryKey: ["divb-calendar", statusFilter, platformFilter],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (statusFilter !== "all") sp.set("status", statusFilter);
      if (platformFilter !== "all") sp.set("platform", platformFilter);
      return divBFetch(`/api/ops/division-b/calendar?${sp.toString()}`);
    }
  });

  const scheduled = (data?.posts ?? [])
    .filter((p) => Boolean(p.scheduled_at))
    .sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)));

  const unscheduled = [
    ...(data?.posts ?? [])
      .filter((p) => !p.scheduled_at)
      .map((p) => ({
        id: p.id,
        kind: "Post" as const,
        title: p.title ?? p.deliverable_key,
        campaign: p.campaign_name,
        status: p.status,
        href: `/division-b/content-studio/${p.id}`
      })),
    ...(data?.newsletters ?? []).map((n) => ({
      id: n.id,
      kind: "Newsletter" as const,
      title: n.subject ?? n.deliverable_key,
      campaign: n.campaign_name,
      status: n.status,
      href: `/division-b/newsletters/${n.id}`
    }))
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="border-b border-border/70 pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Division B · Australia/Sydney</p>
        <h1 className="font-editorial mt-1 text-3xl font-medium">Content Calendar</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Scheduled and unscheduled deliverables. Calendar entries are for visibility only and never auto-publish content.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
          <option value="all">All statuses</option>
          <option value="approved">Approved</option>
          <option value="pending_review">Pending review</option>
          <option value="needs_revision">Needs revision</option>
        </select>
        <select value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
          <option value="all">All platforms</option>
          <option value="facebook">Facebook</option>
          <option value="instagram">Instagram</option>
          <option value="newsletter">Newsletter</option>
        </select>
      </div>

      {error && (
        <DivBErrorBanner message={error instanceof Error ? error.message : "Could not load calendar."} onRetry={() => void refetch()} />
      )}

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl border bg-card" />
      ) : (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="font-editorial text-xl font-medium">Scheduled (Australia/Sydney)</h2>
            {scheduled.length === 0 ? (
              <DivBEmptyState
                title="No scheduled posts yet"
                description="Posts with a proposed scheduled_at timestamp will appear here in chronological order."
              />
            ) : (
              <div className="divide-y rounded-2xl border bg-card">
                {scheduled.map((p) => (
                  <Link
                    key={p.id}
                    href={`/division-b/content-studio/${p.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/30"
                  >
                    <div>
                      <p className="text-xs font-semibold tabular-nums text-[var(--hr-forest)] dark:text-emerald-400">
                        {formatSydneyDateTime(p.scheduled_at)}
                      </p>
                      <p className="mt-0.5 font-semibold">{p.title ?? p.deliverable_key}</p>
                      <p className="text-xs text-muted-foreground">{p.campaign_name}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <DivBStatusBadge status={p.status} />
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-editorial text-xl font-medium">Unscheduled Deliverables</h2>
            {unscheduled.length === 0 ? (
              <p className="text-sm text-muted-foreground">No unscheduled items match the current filters.</p>
            ) : (
              <div className="divide-y rounded-2xl border bg-card">
                {unscheduled.map((item) => (
                  <Link
                    key={`${item.kind}-${item.id}`}
                    href={item.href}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/30"
                  >
                    <div>
                      <p className="font-semibold">{item.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.kind} · {item.campaign}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <DivBStatusBadge status={item.status} />
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
