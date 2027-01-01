"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import {
  DivBEmptyState,
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import { formatSydneyDate, formatSydneyDateTime } from "@/types/division-b";

interface PendingDivisionBPayload {
  total_pending: number;
  plans: Array<{
    id: string;
    campaign_id: string;
    campaign_name: string;
    campaign_type: string;
    status: string;
    version: number;
    coverage_start: string;
    coverage_end: string;
    updated_at: string;
    href: string;
  }>;
  posts: Array<{
    id: string;
    campaign_run_id: string;
    campaign_name: string;
    title: string;
    content_type: string;
    version: number;
    updated_at: string;
    href: string;
  }>;
  newsletters: Array<{
    id: string;
    campaign_run_id: string;
    campaign_name: string;
    title: string;
    version: number;
    updated_at: string;
    href: string;
  }>;
}

export function DivisionBPendingReviewSection() {
  const { data, isLoading, error, refetch } = useQuery<PendingDivisionBPayload>({
    queryKey: ["divb-pending-reviews"],
    queryFn: () => divBFetch("/api/ops/division-b/pending-reviews"),
    retry: false
  });

  if (isLoading) {
    return <div className="h-32 animate-pulse rounded-2xl border bg-card" />;
  }

  if (error) {
    return (
      <DivBErrorBanner
        message={error instanceof Error ? error.message : "Could not load Division B reviews."}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data || data.total_pending === 0) {
    return (
      <DivBEmptyState
        title="No Division B items awaiting review"
        description="Pending Harper/Olivia campaign plans, Lisa social posts, and Olivia newsletter drafts will appear here."
      />
    );
  }

  return (
    <div className="space-y-4">
      {data.plans.length > 0 && (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="border-b bg-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Division B · Campaign Plans ({data.plans.length})
          </div>
          <div className="divide-y">
            {data.plans.map((p) => (
              <Link key={p.id} href={p.href} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/30">
                <div>
                  <p className="font-semibold">{p.campaign_name}</p>
                  <p className="text-xs text-muted-foreground capitalize">
                    {p.campaign_type} plan v{p.version} · {formatSydneyDate(p.coverage_start)} – {formatSydneyDate(p.coverage_end)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <DivBStatusBadge status={p.status} />
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {data.posts.length > 0 && (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="border-b bg-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Division B · Social Media Posts ({data.posts.length})
          </div>
          <div className="divide-y">
            {data.posts.map((p) => (
              <Link key={p.id} href={p.href} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/30">
                <div>
                  <p className="font-semibold">{p.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.campaign_name} · {p.content_type} · v{p.version} · {formatSydneyDateTime(p.updated_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <DivBStatusBadge status="pending_review" />
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {data.newsletters.length > 0 && (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="border-b bg-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Division B · Newsletter Drafts ({data.newsletters.length})
          </div>
          <div className="divide-y">
            {data.newsletters.map((n) => (
              <Link key={n.id} href={n.href} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/30">
                <div>
                  <p className="font-semibold">{n.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {n.campaign_name} · v{n.version} · {formatSydneyDateTime(n.updated_at)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <DivBStatusBadge status="pending_review" />
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
