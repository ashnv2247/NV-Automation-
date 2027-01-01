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
import { formatSydneyDate, type DivBNewsletterRecord } from "@/types/division-b";

type NewsletterRow = DivBNewsletterRecord & {
  campaign_name: string;
  coverage_start: string | null;
  coverage_end: string | null;
};

export default function NewslettersPage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const { data, isLoading, error, refetch } = useQuery<{ newsletters: NewsletterRow[] }>({
    queryKey: ["divb-newsletters", statusFilter],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (statusFilter !== "all") sp.set("status", statusFilter);
      return divBFetch(`/api/ops/division-b/newsletters?${sp.toString()}`);
    }
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="border-b border-border/70 pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Division B · Olivia (B4–B5)</p>
        <h1 className="font-editorial mt-1 text-3xl font-medium">Newsletters</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review newsletter drafts created from approved Olivia (B4) plans. Live subscriber sending remains disabled.
        </p>
      </div>

      <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-10 rounded-xl border bg-card px-3 text-sm">
        <option value="all">All statuses</option>
        <option value="pending_review">Pending review</option>
        <option value="needs_revision">Needs revision</option>
        <option value="approved">Approved</option>
        <option value="preparing">Preparing</option>
        <option value="pending">Pending</option>
        <option value="failed">Failed</option>
      </select>

      {error && (
        <DivBErrorBanner message={error instanceof Error ? error.message : "Could not load newsletters."} onRetry={() => void refetch()} />
      )}

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl border bg-card" />
      ) : !data || data.newsletters.length === 0 ? (
        <DivBEmptyState
          title="No newsletter drafts yet"
          description="Create a newsletter campaign, start a run, and approve Olivia's plan to begin draft creation."
        />
      ) : (
        <div className="divide-y rounded-2xl border bg-card">
          {data.newsletters.map((n) => (
            <Link
              key={n.id}
              href={`/division-b/newsletters/${n.id}`}
              className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/30"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{n.subject ?? n.deliverable_key}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {n.campaign_name} · v{n.version}
                  {n.coverage_start ? ` · ${formatSydneyDate(n.coverage_start)} – ${formatSydneyDate(n.coverage_end)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <DivBStatusBadge status={n.status} />
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
