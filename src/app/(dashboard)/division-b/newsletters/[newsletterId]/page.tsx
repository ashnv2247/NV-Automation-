"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, History } from "lucide-react";
import {
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  formatSydneyDateTime,
  normalizeNewsletterSections,
  type DivBActivityLogRecord,
  type DivBNewsletterRecord
} from "@/types/division-b";

export default function NewsletterDetailPage({
  params
}: {
  params: Promise<{ newsletterId: string }>;
}) {
  const { newsletterId } = use(params);
  const queryClient = useQueryClient();
  const [previewTab, setPreviewTab] = useState<"sections" | "html" | "text">("sections");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<{
    newsletter: DivBNewsletterRecord;
    run: { id: string; campaign_id: string; campaign_snapshot?: { name?: string }; plan_version: number } | null;
    previous_snapshots: DivBActivityLogRecord[];
  }>({
    queryKey: ["divb-newsletter", newsletterId],
    queryFn: () => divBFetch(`/api/ops/division-b/newsletters/${newsletterId}`)
  });

  async function submitReview(decision: "approved" | "changes_requested") {
    if (!data) return;
    setActionError(null);
    if (decision === "changes_requested" && !feedback.trim()) {
      setActionError("Enter feedback before requesting newsletter revisions.");
      return;
    }
    setBusy(true);
    try {
      await divBFetch(`/api/ops/division-b/newsletters/${newsletterId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_version: data.newsletter.version,
          decision,
          feedback: feedback.trim() || null,
          idempotency_key: `nl-review:${newsletterId}:v${data.newsletter.version}:${decision}:${Date.now()}`
        })
      });
      setFeedback("");
      await queryClient.invalidateQueries({ queryKey: ["divb-newsletter", newsletterId] });
      await queryClient.invalidateQueries({ queryKey: ["divb-newsletters"] });
      await queryClient.invalidateQueries({ queryKey: ["divb-overview"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save decision.");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <div className="h-80 animate-pulse rounded-2xl border bg-card" />;
  if (error || !data) {
    return <DivBErrorBanner message={error instanceof Error ? error.message : "Newsletter not found."} onRetry={() => void refetch()} />;
  }

  const { newsletter, run, previous_snapshots } = data;
  const sections = normalizeNewsletterSections(newsletter.content?.sections);
  const canReview = newsletter.status === "pending_review" || newsletter.status === "approved";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link href="/division-b/newsletters" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Newsletters
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-editorial text-3xl font-medium">
                {newsletter.subject ?? newsletter.deliverable_key}
              </h1>
              <DivBStatusBadge status={newsletter.status} />
            </div>
            {newsletter.preview_text && (
              <p className="mt-1 text-sm text-muted-foreground">{newsletter.preview_text}</p>
            )}
            <p className="mt-1.5 text-xs text-muted-foreground">
              {run?.campaign_snapshot?.name ?? "Newsletter"} · Draft v{newsletter.version}
              {newsletter.audience_reference ? ` · Audience: ${newsletter.audience_reference}` : ""}
              {run && (
                <>
                  {" · "}
                  <Link href={`/division-b/campaigns/${run.campaign_id}/runs/${run.id}`} className="underline hover:text-foreground">
                    View plan &amp; run
                  </Link>
                </>
              )}
            </p>
          </div>
          {previous_snapshots.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3.5 text-xs font-semibold hover:bg-muted"
            >
              <History className="h-3.5 w-3.5" />
              Version history ({previous_snapshots.length})
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {actionError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border bg-card p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2 border-b pb-3">
            {(["sections", "html", "text"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPreviewTab(tab)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize ${
                  previewTab === tab ? "bg-ink text-white" : "bg-muted text-muted-foreground"
                }`}
              >
                {tab === "html" ? "HTML (Sandboxed)" : tab === "text" ? "Plain Text" : "Sections"}
              </button>
            ))}
          </div>

          {previewTab === "sections" && (
            <div className="space-y-4">
              {sections.length === 0 ? (
                <p className="text-sm text-muted-foreground">No structured sections yet.</p>
              ) : (
                sections.map((s, idx) => (
                  <div key={idx} className="rounded-xl border bg-muted/20 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{s.type}</p>
                    <h3 className="mt-1 font-editorial text-lg font-medium">{s.heading}</h3>
                    {s.body && <p className="mt-1.5 whitespace-pre-wrap text-sm">{s.body}</p>}
                  </div>
                ))
              )}
            </div>
          )}

          {previewTab === "html" && (
            newsletter.html_content ? (
              <iframe
                title="Newsletter HTML preview"
                sandbox=""
                srcDoc={newsletter.html_content}
                className="h-[520px] w-full rounded-xl border bg-white"
              />
            ) : (
              <p className="text-sm text-muted-foreground">No HTML preview attached yet.</p>
            )
          )}

          {previewTab === "text" && (
            <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap rounded-xl border bg-muted/30 p-4 text-xs">
              {newsletter.plain_text || "No plain-text version attached yet."}
            </pre>
          )}
        </section>

        <section className="space-y-4">
          {canReview && (
            <div className="rounded-2xl border bg-card p-5 space-y-3">
              <h2 className="font-editorial text-lg font-medium">Final Draft Approval</h2>
              <p className="text-xs text-muted-foreground">
                Approving marks this draft as Approved — Ready for Distribution. It does not send to subscribers.
              </p>
              <textarea
                rows={4}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Revision feedback for Olivia (B5) — required when requesting changes."
                className="w-full rounded-xl border bg-background p-3 text-sm"
              />
              {newsletter.status === "pending_review" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submitReview("approved")}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--hr-forest)] px-5 text-sm font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve final draft v{newsletter.version}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitReview("changes_requested")}
                className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-5 text-sm font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
              >
                Request revision
              </button>
            </div>
          )}

          <div className="rounded-2xl border bg-card p-5 text-xs space-y-2">
            <h3 className="font-semibold text-foreground uppercase tracking-wider">Distribution status</h3>
            <p className="text-muted-foreground">
              External email sending is disabled in this milestone. Verified provider receipts will appear inside <code className="font-mono">distribution</code> once enabled.
            </p>
          </div>
        </section>
      </div>

      {showHistory && previous_snapshots.length > 0 && (
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="font-editorial text-lg font-medium">Previous Draft Snapshots</h2>
          {previous_snapshots.map((log) => (
            <div key={log.id} className="rounded-xl border bg-muted/20 p-4 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="font-semibold">v{String(log.details.previous_version ?? "?")} → v{String(log.details.new_version ?? log.entity_version)}</span>
                <span className="text-muted-foreground">{formatSydneyDateTime(log.created_at)}</span>
              </div>
              {Boolean(log.details.feedback) && <p className="text-amber-800 dark:text-amber-200">Feedback: {String(log.details.feedback)}</p>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
