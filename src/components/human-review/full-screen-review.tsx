"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckSquare,
  ExternalLink,
  ImageOff,
  Square
} from "lucide-react";
import { DispatchHeader } from "@/components/dispatch/layout/DispatchHeader";
import {
  DispatchErrorState,
  DispatchStatusLabel
} from "@/components/dispatch/shared/DispatchStates";
import { hiveHeaders, hiveSprites } from "@/lib/hive/assets";
import { RejectDialog, RevisionDialog } from "./batch-dialogs";
import type { HumanReviewItem, ReviewBatchSummary } from "@/types/human-review";

export function FullScreenReview({
  batchId,
  contentType,
  recordId
}: {
  batchId: string;
  contentType: string;
  recordId: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [stampConfirmed, setStampConfirmed] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const { data, isLoading, error, refetch } = useQuery<{
    batch: ReviewBatchSummary;
    items: HumanReviewItem[];
  }>({
    queryKey: ["human-review-batch", batchId],
    queryFn: async () => {
      const res = await fetch(`/api/ops/human-review/batches/${batchId}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error?.message || "Failed to load batch");
      return json.data;
    }
  });

  const items = data?.items ?? [];
  const currentIndex = items.findIndex((i) => i.content_type === contentType && i.id === recordId);
  const item = currentIndex >= 0 ? items[currentIndex]! : null;
  const nextItem = currentIndex >= 0 && currentIndex + 1 < items.length ? items[currentIndex + 1]! : null;

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["human-review-batch", batchId] }),
      queryClient.invalidateQueries({ queryKey: ["human-review-batches"] })
    ]);
  }

  async function handleDecision(
    decision: "approved" | "rejected" | "revision_requested" | "deferred",
    opts?: { reason?: string; notes?: string; next?: boolean; publish?: boolean }
  ) {
    if (!item) return;
    setActionError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/ops/human-review/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batch_id: batchId,
          items: [{ content_type: item.content_type, record_id: item.id }],
          decision,
          rejection_reason: opts?.reason,
          review_notes: opts?.notes ?? (notes.trim() || undefined)
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionError(json.error?.message ?? "Couldn't save your decision.");
        return;
      }

      if (opts?.publish && decision === "approved") {
        const pubRes = await fetch("/api/ops/human-review/publish", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batch_id: batchId,
            items: [{ content_type: item.content_type, record_id: item.id }]
          })
        });
        const pubJson = await pubRes.json();
        if (!pubRes.ok || !pubJson.success || pubJson.data?.failed_count > 0) {
          const firstErr = pubJson.data?.results?.[0]?.error;
          setActionError(firstErr ?? pubJson.error?.message ?? "Saved approval, but website publishing failed.");
          await refresh();
          return;
        }
        setStampConfirmed("Published");
      } else {
        setStampConfirmed(decision === "approved" ? "Approved" : decision === "rejected" ? "Rejected" : "Returned");
      }

      setNotes("");
      await refresh();
      if (opts?.next && nextItem) {
        router.push(`/human-review/${batchId}/${nextItem.content_type}/${nextItem.id}`);
      }
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return <div className="p-8 text-sm text-[var(--hive-muted)]">Loading inspection desk...</div>;
  }

  if (error || !item || !data) {
    return (
      <div className="p-8 space-y-4">
        <DispatchErrorState
          message={error instanceof Error ? error.message : "Record not found in this review batch."}
          onRetry={() => void refetch()}
        />
        <Link href={`/human-review/${batchId}`} className="hive-btn-paper">
          <ArrowLeft className="h-4 w-4" /> Back to batch
        </Link>
      </div>
    );
  }

  const imgSrc = item.stored_image_url || item.image_url;
  const pct = items.length > 0 ? Math.round(((currentIndex + 1) / items.length) * 100) : 0;
  const qaPassed = item.qa?.status === "qa_passed" || item.preparation_status === "qa_passed";
  const hasErrors = (item.eligibility?.errors?.length ?? 0) > 0;
  const canPublish = qaPassed && !hasErrors && !item.is_published;

  const qaChecks = [
    { label: "Source accessible and relevant", verified: Boolean(item.source_url) && qaPassed },
    { label: "Facts, names and details checked", verified: qaPassed },
    { label: "Image appropriate and verified", verified: Boolean(item.stored_image_url || item.image_url) && qaPassed },
    { label: "Content aligns with HIVE guidelines", verified: qaPassed },
    { label: "No blocking eligibility issues", verified: !hasErrors }
  ];

  return (
    <div className="min-h-full">
      <DispatchHeader variant="compact" image={hiveHeaders.reviewDetail} backgroundPosition="center center" />

      <div className="space-y-5 px-6 py-5 sm:px-8">
        {/* Breadcrumb + Batch Progress */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hive-rule-soft)] pb-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/human-review/${batchId}`}
              className="hive-mono inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--hive-muted)] hover:text-[var(--hive-text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Human Review / Item Detail</span>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <span className="hive-mono text-[11px] uppercase tracking-wider text-[var(--hive-muted)]">
              Item {currentIndex + 1} of {items.length}
            </span>
            <div className="hive-progress w-32">
              <span style={{ width: `${pct}%` }} />
            </div>
            <span className="hive-mono text-[11px] font-semibold">{pct}%</span>
          </div>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hive-rule)] pb-4">
          <h1 className="hive-serif text-[32px] font-bold tracking-[-0.03em]">Human Review</h1>
          <div className="flex items-center gap-3">
            <DispatchStatusLabel status={item.workflow_status ?? item.status} />
            <p className="hive-mono hidden text-[10px] uppercase tracking-wider text-[var(--hive-muted)] sm:block">
              Review, verify, and approve content for publication.
            </p>
          </div>
        </div>

        {actionError && (
          <DispatchErrorState message={actionError} />
        )}

        {/* 3-Column Inspection Desk */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Content Preview */}
          <section className="space-y-4 lg:col-span-5">
            <div className="aspect-[16/10] overflow-hidden rounded-[3px] border border-[var(--hive-rule)] bg-[var(--hive-paper-deep)]">
              {imgSrc ? (
                <img src={imgSrc} alt={item.title} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center text-[var(--hive-muted)]">
                  <ImageOff className="h-7 w-7 opacity-40" />
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="rounded-[4px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)] p-3">
                <p className="hive-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--hive-muted)]">
                  Title
                </p>
                <p className="mt-1 font-semibold text-[var(--hive-text)]">{item.title}</p>
              </div>
              <div className="rounded-[4px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)] p-3">
                <p className="hive-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--hive-muted)]">
                  Summary
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--hive-text)]">
                  {item.short_description || item.description || "No summary recorded."}
                </p>
              </div>
              <div className="rounded-[4px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)] p-3">
                <p className="hive-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--hive-muted)]">
                  Source
                </p>
                {item.source_url ? (
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--hive-olive)] hover:underline"
                  >
                    <span className="truncate">{item.source_url}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ) : (
                  <p className="mt-1 text-xs text-[var(--hive-muted)]">No source URL recorded.</p>
                )}
              </div>
            </div>
          </section>

          {/* Centre: QA Verification Evidence */}
          <section className="space-y-4 lg:col-span-4 lg:border-x lg:border-[var(--hive-rule-soft)] lg:px-6">
            <div>
              <p className="hive-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--hive-muted)]">
                QA Verification
              </p>
              <p className="mt-1 text-xs text-[var(--hive-muted)]">
                {qaPassed
                  ? "Independent quality assurance passed for this version."
                  : "QA has not verified all checks yet — publishing remains locked."}
              </p>
            </div>

            <ul className="space-y-2.5">
              {qaChecks.map((check) => (
                <li key={check.label} className="flex items-start gap-2.5 text-sm">
                  {check.verified ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[var(--hive-olive)]" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-[var(--hive-rule)]" />
                  )}
                  <span className={check.verified ? "text-[var(--hive-text)]" : "text-[var(--hive-muted)]"}>
                    {check.label}
                  </span>
                </li>
              ))}
            </ul>

            {hasErrors && (
              <div className="rounded-[4px] border border-[#C99B92] bg-[#F1D7D1] p-3 text-xs text-[#6E261F]">
                <p className="font-semibold">Blocking issues</p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {item.eligibility.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="pt-2">
              <label className="hive-mono block text-[10px] font-semibold uppercase tracking-wider text-[var(--hive-muted)]">
                Notes (optional)
              </label>
              <textarea
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add a note for the record..."
                className="mt-1.5 w-full rounded-[4px] border border-[var(--hive-rule)] bg-[var(--hive-paper-light)] p-3 text-sm"
              />
            </div>
          </section>

          {/* Right: Human Decision */}
          <section className="flex flex-col space-y-4 lg:col-span-3">
            <div className="space-y-3 rounded-[4px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)] p-4">
              <p className="hive-group-tag w-full justify-center bg-[var(--hive-amber)] text-[#1D170E]">
                {item.is_published ? "Confirmed published" : "Needs your decision"}
              </p>

              <p className="text-xs leading-relaxed text-[var(--hive-muted)]">
                {item.is_published
                  ? "This record is live on Neighbourhood Voice."
                  : canPublish
                    ? "This item has passed QA checks and is ready to publish."
                    : "Publishing is disabled until independent QA and eligibility checks pass."}
              </p>

              {stampConfirmed && (
                <div className="hive-stamp-confirmed flex items-center gap-2.5 rounded-[4px] border border-[#9AA88D] bg-[#C7D0BB] px-3 py-2 text-xs font-bold text-[#223326]">
                  <img src={hiveSprites.stamp} alt="" aria-hidden="true" className="h-7 w-7 object-contain" />
                  <span>{stampConfirmed} — confirmed by server</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy || !canPublish}
                onClick={() => void handleDecision("approved", { publish: true })}
                className="hive-btn-amber w-full"
              >
                {item.is_published ? "Already published" : "Approve & publish"}
              </button>

              <button
                type="button"
                disabled={busy || item.is_published}
                onClick={() => setRevisionOpen(true)}
                className="hive-btn-paper w-full"
              >
                Request changes
              </button>

              <button
                type="button"
                disabled={busy || item.is_published}
                onClick={() => setRejectOpen(true)}
                className="w-full rounded-[4px] py-1.5 text-xs font-semibold text-[#742821] hover:underline disabled:opacity-40"
              >
                Reject item
              </button>
            </div>

            {nextItem && (
              <div className="space-y-2 border-t border-[var(--hive-rule-soft)] pt-4">
                <p className="hive-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--hive-muted)]">
                  Next in batch
                </p>
                <Link
                  href={`/human-review/${batchId}/${nextItem.content_type}/${nextItem.id}`}
                  className="hive-card flex items-center gap-3 p-2.5 hover:border-[var(--hive-olive)]"
                >
                  <div className="h-11 w-14 shrink-0 overflow-hidden rounded-[2px] bg-[var(--hive-paper-deep)]">
                    {(nextItem.stored_image_url || nextItem.image_url) ? (
                      <img src={(nextItem.stored_image_url || nextItem.image_url) ?? ""} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-[var(--hive-muted)]">
                        <ImageOff className="h-3.5 w-3.5 opacity-50" />
                      </div>
                    )}
                  </div>
                  <p className="line-clamp-2 flex-1 text-xs font-semibold">{nextItem.title}</p>
                </Link>
                <Link
                  href={`/human-review/${batchId}/${nextItem.content_type}/${nextItem.id}`}
                  className="hive-btn-olive w-full"
                >
                  <span>Next item</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>

      {rejectOpen && (
        <RejectDialog
          count={1}
          busy={busy}
          onClose={() => setRejectOpen(false)}
          onConfirm={(reason, note) => {
            setRejectOpen(false);
            void handleDecision("rejected", { reason, notes: note });
          }}
        />
      )}
      {revisionOpen && (
        <RevisionDialog
          count={1}
          busy={busy}
          onClose={() => setRevisionOpen(false)}
          onConfirm={(note) => {
            setRevisionOpen(false);
            void handleDecision("revision_requested", { notes: note });
          }}
        />
      )}
    </div>
  );
}
