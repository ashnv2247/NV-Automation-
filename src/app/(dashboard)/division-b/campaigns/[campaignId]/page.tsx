"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Copy, Pause, Play, Rocket } from "lucide-react";
import {
  DivBEmptyState,
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  countRequestedDeliverables,
  formatSydneyDate,
  formatSydneyDateTime,
  type DivBCampaignRecord,
  type DivBCampaignRunRecord
} from "@/types/division-b";

function todayIso(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
}

function plusDaysIso(days: number): string {
  const dt = new Date(Date.now() + days * 86_400_000);
  return dt.toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
}

export default function CampaignDetailPage({
  params
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = use(params);
  const router = useRouter();
  const queryClient = useQueryClient();

  const [coverageStart, setCoverageStart] = useState(todayIso());
  const [coverageEnd, setCoverageEnd] = useState(plusDaysIso(6));
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery<{
    campaign: DivBCampaignRecord;
    runs: DivBCampaignRunRecord[];
  }>({
    queryKey: ["divb-campaign", campaignId],
    queryFn: () => divBFetch(`/api/ops/division-b/campaigns/${campaignId}`)
  });

  async function setLifecycle(nextStatus: "active" | "paused" | "archived") {
    setActionError(null);
    setBusy(true);
    try {
      await divBFetch(`/api/ops/division-b/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus })
      });
      await queryClient.invalidateQueries({ queryKey: ["divb-campaign", campaignId] });
      await queryClient.invalidateQueries({ queryKey: ["divb-campaigns"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update campaign.");
    } finally {
      setBusy(false);
    }
  }

  async function duplicate() {
    setActionError(null);
    setBusy(true);
    try {
      const copy = await divBFetch<DivBCampaignRecord>(`/api/ops/division-b/campaigns/${campaignId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate" })
      });
      router.push(`/division-b/campaigns/${copy.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to duplicate campaign.");
    } finally {
      setBusy(false);
    }
  }

  async function startRun(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setBusy(true);
    try {
      const run = await divBFetch<DivBCampaignRunRecord>(`/api/ops/division-b/campaigns/${campaignId}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverage_start: coverageStart, coverage_end: coverageEnd })
      });
      await queryClient.invalidateQueries({ queryKey: ["divb-campaign", campaignId] });
      router.push(`/division-b/campaigns/${campaignId}/runs/${run.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to start run.");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl border bg-card" />;
  if (error || !data) {
    return <DivBErrorBanner message={error instanceof Error ? error.message : "Campaign not found."} onRetry={() => void refetch()} />;
  }

  const { campaign, runs } = data;
  const requested = countRequestedDeliverables(campaign.campaign_type, campaign.requirements ?? {});

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link href="/division-b/campaigns" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Campaigns
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-editorial text-3xl font-medium">{campaign.name}</h1>
              <DivBStatusBadge status={campaign.status} />
            </div>
            {campaign.description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{campaign.description}</p>}
            <p className="mt-2 text-xs text-muted-foreground capitalize">
              {campaign.campaign_type} · {campaign.platforms.join(", ")} · {requested} deliverables per run
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/division-b/campaigns/${campaign.id}/edit`}
              className="inline-flex h-9 items-center rounded-xl border bg-card px-3.5 text-xs font-semibold hover:bg-muted"
            >
              Edit
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => void duplicate()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3.5 text-xs font-semibold hover:bg-muted"
            >
              <Copy className="h-3.5 w-3.5" /> Duplicate
            </button>
            {campaign.status !== "active" && campaign.status !== "archived" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void setLifecycle("active")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--hr-forest)] px-3.5 text-xs font-semibold text-white"
              >
                <Play className="h-3.5 w-3.5" /> Activate
              </button>
            )}
            {campaign.status === "active" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void setLifecycle("paused")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-semibold text-amber-900"
              >
                <Pause className="h-3.5 w-3.5" /> Pause
              </button>
            )}
          </div>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {actionError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border bg-card p-5 lg:col-span-2 space-y-4">
          <h2 className="font-editorial text-xl font-medium">Campaign Requirements</h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Suburbs</dt>
              <dd className="font-medium">{campaign.requirements?.suburbs?.join(", ") || "All eligible suburbs"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Tone</dt>
              <dd className="font-medium">{campaign.requirements?.tone || "Default"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Audience</dt>
              <dd className="font-medium">{campaign.requirements?.target_audience || "General community"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Reuse policy</dt>
              <dd className="font-medium">{campaign.requirements?.allow_source_reuse ? "Allowed" : "Prefer fresh records"}</dd>
            </div>
          </dl>
          {campaign.instructions && (
            <div className="rounded-xl bg-muted/40 p-3.5 text-sm">
              <p className="text-xs font-medium text-muted-foreground">Instructions</p>
              <p className="mt-1 whitespace-pre-wrap">{campaign.instructions}</p>
            </div>
          )}
        </section>

        <section className="rounded-2xl border bg-card p-5">
          <h2 className="font-editorial text-xl font-medium">Start Campaign Run</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Snapshots this configuration and queues {campaign.campaign_type === "newsletter" ? "Olivia (B4)" : "Harper (B1)"} for planning.
          </p>
          <form onSubmit={startRun} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground">Coverage start (Sydney)</label>
              <input
                type="date"
                value={coverageStart}
                onChange={(e) => setCoverageStart(e.target.value)}
                required
                className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground">Coverage end (Sydney)</label>
              <input
                type="date"
                value={coverageEnd}
                onChange={(e) => setCoverageEnd(e.target.value)}
                required
                className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy || campaign.status !== "active"}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--hr-forest)] px-4 text-sm font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
            >
              <Rocket className="h-4 w-4" />
              {campaign.status === "active" ? "Start run" : "Activate campaign first"}
            </button>
          </form>
        </section>
      </div>

      <section className="space-y-4">
        <h2 className="font-editorial text-xl font-medium">Run History</h2>
        {runs.length === 0 ? (
          <DivBEmptyState
            title="No runs yet"
            description="Activate this campaign and start a run with coverage dates to queue planning."
          />
        ) : (
          <div className="divide-y rounded-2xl border bg-card">
            {runs.map((run) => (
              <Link
                key={run.id}
                href={`/division-b/campaigns/${campaign.id}/runs/${run.id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 transition hover:bg-muted/30"
              >
                <div>
                  <p className="font-semibold text-foreground">
                    {formatSydneyDate(run.coverage_start)} – {formatSydneyDate(run.coverage_end)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Plan v{run.plan_version}
                    {run.approved_plan_version ? ` (approved v${run.approved_plan_version})` : ""}
                    {" · "}Created {formatSydneyDateTime(run.created_at)}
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
      </section>
    </div>
  );
}
