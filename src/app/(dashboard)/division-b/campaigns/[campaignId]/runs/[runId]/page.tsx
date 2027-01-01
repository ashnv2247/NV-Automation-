"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import {
  DivBEmptyState,
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  formatSydneyDate,
  formatSydneyDateTime,
  type DivBActivityLogRecord,
  type DivBCampaignRunRecord,
  type DivBNewsletterRecord,
  type DivBPostRecord
} from "@/types/division-b";

export default function CampaignRunDetailPage({
  params
}: {
  params: Promise<{ campaignId: string; runId: string }>;
}) {
  const { campaignId, runId } = use(params);
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery<{
    run: DivBCampaignRunRecord;
    posts: DivBPostRecord[];
    newsletters: DivBNewsletterRecord[];
    activity: DivBActivityLogRecord[];
  }>({
    queryKey: ["divb-run", runId],
    queryFn: () => divBFetch(`/api/ops/division-b/runs/${runId}`)
  });

  async function submitPlanReview(decision: "approved" | "changes_requested") {
    if (!data) return;
    setActionError(null);
    if (decision === "changes_requested" && !feedback.trim()) {
      setActionError("Enter feedback before requesting plan changes.");
      return;
    }
    setBusy(true);
    try {
      await divBFetch(`/api/ops/division-b/runs/${runId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_version: data.run.plan_version,
          decision,
          feedback: feedback.trim() || null,
          idempotency_key: `plan-review:${runId}:v${data.run.plan_version}:${decision}:${Date.now()}`
        })
      });
      setFeedback("");
      await queryClient.invalidateQueries({ queryKey: ["divb-run", runId] });
      await queryClient.invalidateQueries({ queryKey: ["divb-overview"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Plan review failed.");
    } finally {
      setBusy(false);
    }
  }

  async function runAction(action: "cancel" | "retry") {
    setActionError(null);
    setBusy(true);
    try {
      await divBFetch(`/api/ops/division-b/runs/${runId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "cancel" ? { action, reason: feedback.trim() || undefined } : { action })
      });
      setFeedback("");
      await queryClient.invalidateQueries({ queryKey: ["divb-run", runId] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl border bg-card" />;
  if (error || !data) {
    return <DivBErrorBanner message={error instanceof Error ? error.message : "Run not found."} onRetry={() => void refetch()} />;
  }

  const { run, posts, newsletters, activity } = data;
  const plan = run.plan;
  const canReviewPlan = run.status === "pending_plan_review" || run.status === "insufficient_content";
  const isNewsletter = run.campaign_snapshot?.campaign_type === "newsletter";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link href={`/division-b/campaigns/${campaignId}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to campaign
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-editorial text-3xl font-medium">
                {run.campaign_snapshot?.name ?? "Campaign Run"}
              </h1>
              <DivBStatusBadge status={run.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Coverage: {formatSydneyDate(run.coverage_start)} – {formatSydneyDate(run.coverage_end)} · Plan v{run.plan_version}
              {run.approved_plan_version ? ` (approved v${run.approved_plan_version})` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {run.status === "failed" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction("retry")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink px-3.5 text-xs font-semibold text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retry run
              </button>
            )}
            {run.status !== "cancelled" && run.status !== "completed" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction("cancel")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 text-xs font-semibold text-rose-800"
              >
                <XCircle className="h-3.5 w-3.5" /> Cancel run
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

      {run.error_message && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          <p className="font-semibold">Latest execution error (attempt {run.attempt_count}/3)</p>
          <p className="mt-1">{run.error_message}</p>
        </div>
      )}

      <section className="space-y-4 rounded-2xl border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-medium">
              {isNewsletter ? "Olivia's Newsletter Plan" : "Harper's Campaign Plan"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {plan
                ? `Requested: ${plan.requested_total} · Allocated: ${plan.allocated_total} · Shortages: ${plan.shortages?.length ?? 0}`
                : `Waiting for ${isNewsletter ? "Olivia (B4)" : "Harper (B1)"} to claim this run and submit a plan.`}
            </p>
          </div>
        </div>

        {plan?.summary && <p className="text-sm text-foreground">{plan.summary}</p>}

        {plan?.shortages && plan.shortages.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" /> Content shortages detected
            </p>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              {plan.shortages.map((s, idx) => (
                <li key={idx}>
                  <span className="capitalize font-medium">{s.type}</span>: requested {s.requested}, available {s.available}
                  {s.note ? ` — ${s.note}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}

        {plan?.deliverables && plan.deliverables.length > 0 && (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">Deliverable</th>
                  <th className="px-3.5 py-2.5">Type</th>
                  <th className="px-3.5 py-2.5">Sources</th>
                  <th className="px-3.5 py-2.5">Platforms</th>
                  <th className="px-3.5 py-2.5">Direction</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {plan.deliverables.map((d, idx) => (
                  <tr key={`${d.id ?? d.type}-${idx}`}>
                    <td className="px-3.5 py-2.5 font-medium">{d.title ?? d.id}</td>
                    <td className="px-3.5 py-2.5 capitalize text-xs">{d.type}</td>
                    <td className="px-3.5 py-2.5 text-xs text-muted-foreground">
                      {d.source_references?.map((s) => `${s.source_type}:${s.source_id.slice(0, 8)}`).join(", ") || "—"}
                    </td>
                    <td className="px-3.5 py-2.5 capitalize text-xs">{d.platforms?.join(", ") || "—"}</td>
                    <td className="px-3.5 py-2.5 text-xs text-muted-foreground">{d.creative_direction ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canReviewPlan && (
          <div className="space-y-3 border-t pt-4">
            <label className="block text-sm font-medium">Review feedback (required to request plan changes)</label>
            <textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Explain what should be replaced, added, or adjusted before content production."
              className="w-full rounded-xl border bg-background p-3 text-sm"
            />
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={busy || run.status === "insufficient_content"}
                onClick={() => void submitPlanReview("approved")}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--hr-forest)] px-5 text-sm font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve plan v{run.plan_version}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitPlanReview("changes_requested")}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-5 text-sm font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
              >
                Request plan changes
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-editorial text-xl font-medium">
          {isNewsletter ? "Newsletter Drafts" : "Social Posts"}
        </h2>
        {(isNewsletter ? newsletters.length === 0 : posts.length === 0) ? (
          <DivBEmptyState
            title="No deliverables yet"
            description="Once the plan is approved, Lisa (B2) or Olivia (B5) will create deliverables from the approved plan."
          />
        ) : (
          <div className="divide-y rounded-2xl border bg-card">
            {isNewsletter
              ? newsletters.map((n) => (
                  <Link
                    key={n.id}
                    href={`/division-b/newsletters/${n.id}`}
                    className="flex items-center justify-between gap-3 p-4 hover:bg-muted/30"
                  >
                    <div>
                      <p className="font-semibold">{n.subject ?? n.deliverable_key}</p>
                      <p className="text-xs text-muted-foreground">v{n.version}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <DivBStatusBadge status={n.status} />
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </Link>
                ))
              : posts.map((p) => (
                  <Link
                    key={p.id}
                    href={`/division-b/content-studio/${p.id}`}
                    className="flex items-center justify-between gap-3 p-4 hover:bg-muted/30"
                  >
                    <div>
                      <p className="font-semibold">{p.title ?? p.deliverable_key}</p>
                      <p className="text-xs text-muted-foreground capitalize">
                        {p.content_type} · v{p.version}
                      </p>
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
        <h2 className="font-editorial text-xl font-medium">Run Activity Timeline</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No logged events for this run yet.</p>
        ) : (
          <div className="divide-y rounded-2xl border bg-card">
            {activity.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <span className="font-medium capitalize">{a.action.replaceAll("_", " ")}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {a.job_code ? `${a.job_code} · ` : ""}
                    {a.actor_type}
                    {a.entity_version != null ? ` · v${a.entity_version}` : ""}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <DivBStatusBadge status={a.status} />
                  <span className="text-xs tabular-nums text-muted-foreground">{formatSydneyDateTime(a.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
