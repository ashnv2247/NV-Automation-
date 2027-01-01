"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, History, ImageOff } from "lucide-react";
import {
  DivBErrorBanner,
  divBFetch,
  DivBStatusBadge
} from "@/components/division-b/shared";
import {
  formatSydneyDateTime,
  isSafeHttpsUrl,
  type DivBActivityLogRecord,
  type DivBPostRecord
} from "@/types/division-b";

export default function ContentStudioPostPage({
  params
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = use(params);
  const queryClient = useQueryClient();
  const [platformTab, setPlatformTab] = useState<"facebook" | "instagram">("facebook");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<{
    post: DivBPostRecord;
    run: { id: string; campaign_id: string; campaign_snapshot?: { name?: string }; status: string } | null;
    activity: DivBActivityLogRecord[];
    previous_snapshots: DivBActivityLogRecord[];
  }>({
    queryKey: ["divb-post", postId],
    queryFn: () => divBFetch(`/api/ops/division-b/posts/${postId}`)
  });

  async function submitReview(decision: "approved" | "changes_requested") {
    if (!data) return;
    setActionError(null);
    if (decision === "changes_requested" && !feedback.trim()) {
      setActionError("Enter feedback before requesting a revision.");
      return;
    }
    setBusy(true);
    try {
      await divBFetch(`/api/ops/division-b/posts/${postId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expected_version: data.post.version,
          decision,
          feedback: feedback.trim() || null,
          idempotency_key: `post-review:${postId}:v${data.post.version}:${decision}:${Date.now()}`
        })
      });
      setFeedback("");
      await queryClient.invalidateQueries({ queryKey: ["divb-post", postId] });
      await queryClient.invalidateQueries({ queryKey: ["divb-posts"] });
      await queryClient.invalidateQueries({ queryKey: ["divb-overview"] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save decision.");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <div className="h-80 animate-pulse rounded-2xl border bg-card" />;
  if (error || !data) {
    return <DivBErrorBanner message={error instanceof Error ? error.message : "Post not found."} onRetry={() => void refetch()} />;
  }

  const { post, run, previous_snapshots } = data;
  const activeCaption = post.captions?.[platformTab];
  const canReview = post.status === "pending_review" || post.status === "approved";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <Link href="/division-b/content-studio" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Content Studio
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4 border-b border-border/70 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-editorial text-3xl font-medium">{post.title ?? post.deliverable_key}</h1>
              <DivBStatusBadge status={post.status} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {run?.campaign_snapshot?.name ?? "Campaign"} · Version v{post.version}
              {post.approved_version ? ` · Approved v${post.approved_version}` : ""}
              {run && (
                <>
                  {" · "}
                  <Link href={`/division-b/campaigns/${run.campaign_id}/runs/${run.id}`} className="underline hover:text-foreground">
                    View run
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
              {showHistory ? "Hide version history" : `Version history (${previous_snapshots.length})`}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          {actionError}
        </div>
      )}

      {post.error_message && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          <strong>Execution error:</strong> {post.error_message} (attempt {post.attempt_count}/3)
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Media Preview */}
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="font-editorial text-lg font-medium">Cloudinary Media</h2>
          {post.media.length === 0 ? (
            <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/40 text-sm text-muted-foreground">
              <ImageOff className="h-7 w-7 opacity-50" />
              <span>No verified Cloudinary media attached yet.</span>
            </div>
          ) : (
            <div className="space-y-3">
              {[...post.media]
                .sort((a, b) => (a.position ?? 1) - (b.position ?? 1))
                .map((item) => (
                  <div key={item.public_id} className="overflow-hidden rounded-xl border bg-muted/20">
                    {isSafeHttpsUrl(item.url) ? (
                      <img src={item.url} alt={item.alt_text ?? post.title ?? "Creative"} className="w-full object-cover" />
                    ) : (
                      <div className="p-6 text-xs text-rose-700">Blocked non-HTTPS media URL.</div>
                    )}
                    <div className="space-y-1 p-3 text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">Slide {item.position} · {item.type}</p>
                      <p>Alt text: {item.alt_text || "Not provided"}</p>
                      <p className="truncate font-mono text-[11px]">{item.public_id}</p>
                    </div>
                  </div>
                ))}
            </div>
          )}

          <div className="border-t pt-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Source References</h3>
            {post.source_references.length === 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">No source references recorded.</p>
            ) : (
              <ul className="mt-1.5 space-y-1 text-xs">
                {post.source_references.map((s) => (
                  <li key={`${s.source_type}-${s.source_id}`} className="font-mono text-muted-foreground">
                    {s.source_type} · {s.source_id}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Captions & Review */}
        <section className="space-y-5">
          <div className="rounded-2xl border bg-card p-5 space-y-4">
            <div className="flex items-center gap-2 border-b pb-3">
              {(["facebook", "instagram"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlatformTab(p)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition ${
                    platformTab === p ? "bg-ink text-white" : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            {activeCaption ? (
              <div className="space-y-3 text-sm">
                <p className="whitespace-pre-wrap leading-relaxed text-foreground">{activeCaption.caption}</p>
                {activeCaption.call_to_action && (
                  <p className="text-xs font-medium text-muted-foreground">CTA: {activeCaption.call_to_action}</p>
                )}
                {(activeCaption.hashtags?.length ?? post.hashtags.length) > 0 && (
                  <p className="text-xs text-sky-700 dark:text-sky-300">
                    {(activeCaption.hashtags ?? post.hashtags).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No {platformTab} caption provided for this version.</p>
            )}
          </div>

          {canReview && (
            <div className="rounded-2xl border bg-card p-5 space-y-3">
              <h2 className="font-editorial text-lg font-medium">Human Review</h2>
              <p className="text-xs text-muted-foreground">
                Approving locks v{post.version} as Approved — Ready for Distribution. Live publishing remains disabled.
              </p>
              <textarea
                rows={3}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Revision instructions for Lisa (B3) — required when requesting changes."
                className="w-full rounded-xl border bg-background p-3 text-sm"
              />
              <div className="flex flex-wrap gap-2.5">
                {post.status === "pending_review" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void submitReview("approved")}
                    className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--hr-forest)] px-5 text-sm font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve v{post.version}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submitReview("changes_requested")}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-5 text-sm font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
                >
                  Request revision
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {showHistory && previous_snapshots.length > 0 && (
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="font-editorial text-lg font-medium">Previous Version Snapshots (from Activity Logs)</h2>
          <div className="space-y-3">
            {previous_snapshots.map((log) => {
              const snap = log.details.previous_snapshot as {
                title?: string;
                captions?: Record<string, { caption?: string }>;
              };
              return (
                <div key={log.id} className="rounded-xl border bg-muted/20 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      Previous v{String(log.details.previous_version ?? "?")} → replaced by v{String(log.details.new_version ?? log.entity_version)}
                    </span>
                    <span>{formatSydneyDateTime(log.created_at)}</span>
                  </div>
                  {Boolean(log.details.feedback) && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                      Feedback: {String(log.details.feedback)}
                    </p>
                  )}
                  <p className="mt-2 font-medium">{snap?.title ?? "—"}</p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">
                    {snap?.captions?.facebook?.caption ?? snap?.captions?.instagram?.caption ?? "No caption snapshot."}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
