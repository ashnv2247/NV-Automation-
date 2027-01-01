"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus, Search } from "lucide-react";
import {
  DivBEmptyState,
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  countRequestedDeliverables,
  formatSydneyDate,
  type DivBCampaignRecord
} from "@/types/division-b";

type CampaignRow = DivBCampaignRecord & {
  run_count: number;
  latest_run: { id: string; status: string; coverage_start: string; coverage_end: string } | null;
  pending_review_runs: number;
};

export default function CampaignsPage() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");

  const { data, isLoading, error, refetch } = useQuery<{ campaigns: CampaignRow[] }>({
    queryKey: ["divb-campaigns", statusFilter, typeFilter, search],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (statusFilter !== "all") sp.set("status", statusFilter);
      if (typeFilter !== "all") sp.set("campaign_type", typeFilter);
      if (search.trim()) sp.set("search", search.trim());
      return divBFetch(`/api/ops/division-b/campaigns?${sp.toString()}`);
    }
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Division B</p>
          <h1 className="font-editorial mt-1 text-3xl font-medium">Campaigns</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Reusable campaign templates. Start runs from any active campaign; edits never mutate historical run snapshots.
          </p>
        </div>
        <Link
          href="/division-b/campaigns/new"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--hr-forest)] px-4 text-sm font-semibold text-white hover:bg-[var(--hr-forest-hover)]"
        >
          <Plus className="h-4 w-4" />
          New campaign
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search campaigns..."
            className="h-10 w-full rounded-xl border bg-card pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-10 rounded-xl border bg-card px-3 text-sm"
        >
          <option value="all">All types</option>
          <option value="social">Social</option>
          <option value="newsletter">Newsletter</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-xl border bg-card px-3 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {error && (
        <DivBErrorBanner message={error instanceof Error ? error.message : "Failed to load campaigns."} onRetry={() => void refetch()} />
      )}

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl border bg-card" />
      ) : !data || data.campaigns.length === 0 ? (
        <DivBEmptyState
          title="No campaigns yet"
          description="Create your first reusable social or newsletter campaign template to begin planning with Harper or Olivia."
          action={
            <Link
              href="/division-b/campaigns/new"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--hr-forest)] px-4 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Create campaign
            </Link>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Deliverables</th>
                <th className="px-4 py-3">Platforms</th>
                <th className="px-4 py-3">Runs</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.campaigns.map((c) => (
                <tr key={c.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3.5">
                    <Link href={`/division-b/campaigns/${c.id}`} className="font-semibold text-foreground hover:underline">
                      {c.name}
                    </Link>
                    {c.description && <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{c.description}</p>}
                  </td>
                  <td className="px-4 py-3.5 capitalize">{c.campaign_type}</td>
                  <td className="px-4 py-3.5 tabular-nums">
                    {countRequestedDeliverables(c.campaign_type, c.requirements ?? {})}
                  </td>
                  <td className="px-4 py-3.5 capitalize text-xs text-muted-foreground">{c.platforms.join(", ") || "—"}</td>
                  <td className="px-4 py-3.5 text-xs">
                    <span className="font-medium tabular-nums">{c.run_count}</span>
                    {c.latest_run && (
                      <span className="ml-2 text-muted-foreground">
                        Last: {formatSydneyDate(c.latest_run.coverage_start)}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <DivBStatusBadge status={c.status} />
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Link
                      href={`/division-b/campaigns/${c.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--hr-forest)] hover:underline dark:text-emerald-400"
                    >
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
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
