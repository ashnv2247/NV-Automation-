"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Calendar, Globe, MapPin, Monitor, Smartphone } from "lucide-react";
import { ContentInspectionPanel } from "./inspection-panel";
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
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);

  const { data, isLoading, error } = useQuery<{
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

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["human-review-batch", batchId] }),
      queryClient.invalidateQueries({ queryKey: ["human-review-batches"] })
    ]);
  }

  async function handleDecision(
    decision: "approved" | "rejected" | "revision_requested" | "deferred",
    opts?: { reason?: string; notes?: string; next?: boolean }
  ) {
    if (!item) return;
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
          review_notes: opts?.notes
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) return;
      await refresh();
      if (opts?.next && currentIndex + 1 < items.length) {
        const nxt = items[currentIndex + 1]!;
        router.push(`/human-review/${batchId}/${nxt.content_type}/${nxt.id}`);
      }
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return <div className="p-8 text-sm text-[var(--hr-muted)]">Loading full-screen review...</div>;
  }

  if (error || !item) {
    return (
      <div className="p-8">
        <p className="text-sm text-[var(--hr-destructive)]">Record not found in this review batch.</p>
        <Link href={`/human-review/${batchId}`} className="mt-3 inline-block text-xs font-semibold text-[var(--hr-forest)] hover:underline">
          ← Back to batch
        </Link>
      </div>
    );
  }

  const imgSrc = item.stored_image_url || item.image_url;

  return (
    <div className="flex h-[calc(100dvh-76px)] flex-col overflow-hidden rounded-2xl bg-[var(--hr-cream)] text-[var(--hr-ink)] lg:flex-row">
      {/* Left: Neighbourhood Voice Public Preview */}
      <div className="flex-1 overflow-y-auto p-6 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/human-review/${batchId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--hr-muted)] hover:text-[var(--hr-forest)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to {data?.batch.name}</span>
          </Link>

          <div className="inline-flex rounded-[8px] border border-[var(--hr-border)] bg-card p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                viewport === "desktop" ? "bg-[var(--hr-warm)] text-[var(--hr-ink)]" : "text-[var(--hr-muted)]"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                viewport === "mobile" ? "bg-[var(--hr-warm)] text-[var(--hr-ink)]" : "text-[var(--hr-muted)]"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Mobile</span>
            </button>
          </div>
        </div>

        <div
          className={`mx-auto overflow-hidden rounded-[14px] border border-[var(--hr-border)] bg-card shadow-xs transition-all ${
            viewport === "mobile" ? "max-w-[390px]" : "max-w-3xl"
          }`}
        >
          <div className="border-b border-[var(--hr-border)] bg-[var(--hr-warm)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--hr-muted)]">
            Neighbourhood Voice Public Preview ({item.content_type})
          </div>

          {imgSrc && (
            <img
              src={imgSrc}
              alt={item.title}
              className={`w-full object-cover ${item.content_type === "magazine" ? "max-h-[420px]" : "aspect-[16/9]"}`}
            />
          )}

          <div className="space-y-4 p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--hr-muted)]">
              {item.category && <span className="uppercase tracking-wider font-semibold">{item.category}</span>}
              {item.suburb && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {item.suburb}
                </span>
              )}
              {item.starts_at && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {new Date(item.starts_at).toLocaleString("en-AU", { timeZone: "Australia/Sydney" })}
                </span>
              )}
            </div>

            <h1 className="font-editorial text-3xl font-semibold leading-tight">{item.title}</h1>

            <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-[var(--hr-ink)]/90">
              {item.description || item.short_description || "No description provided."}
            </p>

            {item.is_published && item.published_url && (
              <a
                href={item.published_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--hr-forest)] hover:underline"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>View live on Neighbourhood Voice ↗</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Right: Inspection & Editing */}
      <div className="h-[55dvh] shrink-0 lg:h-full lg:w-[480px]">
        <ContentInspectionPanel
          batchId={batchId}
          item={item}
          hasPrev={currentIndex > 0}
          hasNext={currentIndex < items.length - 1}
          busy={busy}
          onPrev={() => {
            if (currentIndex > 0) {
              const p = items[currentIndex - 1]!;
              router.push(`/human-review/${batchId}/${p.content_type}/${p.id}`);
            }
          }}
          onNext={() => {
            if (currentIndex < items.length - 1) {
              const n = items[currentIndex + 1]!;
              router.push(`/human-review/${batchId}/${n.content_type}/${n.id}`);
            }
          }}
          onClose={() => router.push(`/human-review/${batchId}`)}
          onApprove={(_, andNext) => handleDecision("approved", { next: andNext })}
          onReject={() => setRejectOpen(true)}
          onRequestRevision={() => setRevisionOpen(true)}
          onDefer={() => handleDecision("deferred", { next: true })}
          onSavedContent={refresh}
        />
      </div>

      {rejectOpen && (
        <RejectDialog
          count={1}
          busy={busy}
          onClose={() => setRejectOpen(false)}
          onConfirm={async (reason, notes) => {
            await handleDecision("rejected", { reason, notes });
            setRejectOpen(false);
          }}
        />
      )}

      {revisionOpen && (
        <RevisionDialog
          count={1}
          busy={busy}
          onClose={() => setRevisionOpen(false)}
          onConfirm={async (notes) => {
            await handleDecision("revision_requested", { notes });
            setRevisionOpen(false);
          }}
        />
      )}
    </div>
  );
}
