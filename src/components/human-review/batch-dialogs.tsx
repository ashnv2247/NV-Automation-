"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, RefreshCw, X, XCircle } from "lucide-react";
import type { HumanReviewItem } from "@/types/human-review";

const REJECTION_REASONS = [
  "Incorrect information",
  "Outdated content",
  "Duplicate",
  "Outside target suburbs",
  "Poor editorial quality",
  "Unverified source",
  "Inappropriate image",
  "Not suitable for publication",
  "Other"
];

export function RejectDialog({
  count,
  busy,
  onClose,
  onConfirm
}: {
  count: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string, notes: string) => void;
}) {
  const [reason, setReason] = useState(REJECTION_REASONS[0]!);
  const [notes, setNotes] = useState("");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Reject content"
        className="w-full max-w-md rounded-[14px] border border-[var(--hr-border)] bg-card p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold">
              Reject {count === 1 ? "item" : `${count} items`}?
            </h2>
            <p className="mt-1 text-xs text-[var(--hr-muted)]">
              Rejected records remain preserved in the database and will not be published.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 hover:bg-[var(--hr-warm)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(reason, notes);
          }}
          className="mt-5 space-y-4"
        >
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold">Reason *</span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="h-10 w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
            >
              {REJECTION_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold">Additional notes</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional context for the automation log..."
              className="w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 py-2 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-[8px] border border-[var(--hr-border)] px-4 text-xs font-medium hover:bg-[var(--hr-warm)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="h-9 rounded-[8px] bg-[var(--hr-destructive)] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Rejecting..." : "Confirm Reject"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RevisionDialog({
  count,
  busy,
  onClose,
  onConfirm
}: {
  count: number;
  busy: boolean;
  onClose: () => void;
  onConfirm: (notes: string) => void;
}) {
  const [notes, setNotes] = useState("");
  const suggestions = [
    "Verify the event date",
    "Improve the description",
    "Replace the image",
    "Confirm offer validity"
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Request revision"
        className="w-full max-w-md rounded-[14px] border border-[var(--hr-border)] bg-card p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold">
              Request revision ({count})
            </h2>
            <p className="mt-1 text-xs text-[var(--hr-muted)]">
              Returns the record to preparing status and increments its version so A5/A6 re-verify it.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 hover:bg-[var(--hr-warm)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!notes.trim()) return;
            onConfirm(notes);
          }}
          className="mt-4 space-y-3"
        >
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setNotes((prev) => (prev ? `${prev}\n• ${s}` : s))}
                className="rounded-full border border-[var(--hr-border)] bg-[var(--hr-warm)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--hr-forest)]"
              >
                + {s}
              </button>
            ))}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold">Editorial instructions *</span>
            <textarea
              required
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Specify what needs to be fixed..."
              className="w-full rounded-[8px] border border-[var(--hr-border)] bg-background px-3 py-2 text-sm focus:border-[var(--hr-forest)] focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-[8px] border border-[var(--hr-border)] px-4 text-xs font-medium hover:bg-[var(--hr-warm)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !notes.trim()}
              className="h-9 rounded-[8px] bg-[var(--hr-warning)] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Sending..." : "Request Revision"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PublishConfirmationDialog({
  items,
  excludedItems,
  busy,
  onClose,
  onConfirm
}: {
  items: HumanReviewItem[];
  excludedItems: HumanReviewItem[];
  busy: boolean;
  onClose: () => void;
  onConfirm: (finalItems: HumanReviewItem[]) => void;
}) {
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [showList, setShowList] = useState(true);

  const finalItems = items.filter((i) => !removedIds.has(`${i.content_type}:${i.id}`));
  const counts = {
    event: finalItems.filter((i) => i.content_type === "event").length,
    business: finalItems.filter((i) => i.content_type === "business").length,
    offer: finalItems.filter((i) => i.content_type === "offer").length,
    magazine: finalItems.filter((i) => i.content_type === "magazine").length
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => !busy && e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Publish approved content"
        className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-[14px] border border-[var(--hr-border)] bg-card shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--hr-border)] px-6 py-5">
          <div>
            <h2 className="font-editorial text-2xl font-semibold">Publish approved content?</h2>
            <p className="mt-1 text-xs text-[var(--hr-muted)]">
              The selected content will become publicly available on Neighbourhood Voice.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 hover:bg-[var(--hr-warm)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)] p-2.5">
              <p className="text-lg font-semibold tabular-nums">{counts.event}</p>
              <p className="text-[11px] text-[var(--hr-muted)]">Events</p>
            </div>
            <div className="rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)] p-2.5">
              <p className="text-lg font-semibold tabular-nums">{counts.business}</p>
              <p className="text-[11px] text-[var(--hr-muted)]">Businesses</p>
            </div>
            <div className="rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)] p-2.5">
              <p className="text-lg font-semibold tabular-nums">{counts.offer}</p>
              <p className="text-[11px] text-[var(--hr-muted)]">Offers</p>
            </div>
            <div className="rounded-[10px] border border-[var(--hr-border)] bg-[var(--hr-warm)] p-2.5">
              <p className="text-lg font-semibold tabular-nums">{counts.magazine}</p>
              <p className="text-[11px] text-[var(--hr-muted)]">Magazines</p>
            </div>
          </div>

          {excludedItems.length > 0 && (
            <div className="rounded-[10px] border border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{excludedItems.length} item(s) excluded (expired, failed validation, or stale approval)</span>
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={() => setShowList((v) => !v)}
              className="text-xs font-semibold text-[var(--hr-forest)] hover:underline"
            >
              {showList ? "Hide" : "Show"} records to publish ({finalItems.length})
            </button>

            {showList && (
              <div className="mt-2 max-h-56 divide-y divide-[var(--hr-border)] overflow-y-auto rounded-[10px] border border-[var(--hr-border)]">
                {items.map((item) => {
                  const key = `${item.content_type}:${item.id}`;
                  const included = !removedIds.has(key);
                  return (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-[var(--hr-warm)]/60"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={() =>
                            setRemovedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(key)) next.delete(key);
                              else next.add(key);
                              return next;
                            })
                          }
                        />
                        <span className="truncate font-medium">{item.title}</span>
                      </div>
                      <span className="shrink-0 capitalize text-[var(--hr-muted)]">
                        {item.content_type}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[var(--hr-border)] px-6 py-4">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-10 rounded-[8px] border border-[var(--hr-border)] px-4 text-xs font-medium hover:bg-[var(--hr-warm)] disabled:opacity-40"
          >
            Continue reviewing
          </button>
          <button
            type="button"
            disabled={busy || finalItems.length === 0}
            onClick={() => onConfirm(finalItems)}
            className="h-10 rounded-[8px] bg-[var(--hr-forest)] px-5 text-xs font-semibold text-white hover:bg-[var(--hr-forest-hover)] disabled:opacity-50"
          >
            {busy ? "Publishing to Neighbourhood Voice..." : `Publish ${finalItems.length} items`}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface PublishResultRow {
  content_type: string;
  record_id: string;
  title: string;
  success: boolean;
  published_url: string | null;
  error: string | null;
}

export function BatchCompletionSummary({
  results,
  onClose,
  onRetryFailed
}: {
  results: PublishResultRow[];
  onClose: () => void;
  onRetryFailed: (failedRows: PublishResultRow[]) => void;
}) {
  const [copied, setCopied] = useState(false);
  const succeeded = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);

  function copyLinks() {
    const links = succeeded
      .map((r) => r.published_url)
      .filter(Boolean)
      .join("\n");
    if (!links) return;
    navigator.clipboard.writeText(links);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Batch publishing results"
        className="flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[14px] border border-[var(--hr-border)] bg-card shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--hr-border)] px-6 py-5">
          <div>
            <h2 className="font-editorial text-2xl font-semibold">Batch publishing results</h2>
            <p className="mt-1 text-xs text-[var(--hr-muted)]">
              {succeeded.length} published · {failed.length} require attention
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 hover:bg-[var(--hr-warm)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {failed.length > 0 && (
            <div className="space-y-2 rounded-[10px] border border-rose-300 bg-rose-50/70 p-4 dark:bg-rose-950/30">
              <p className="text-xs font-semibold text-[var(--hr-destructive)]">
                Failed publications ({failed.length})
              </p>
              <div className="space-y-2">
                {failed.map((f) => (
                  <div key={`${f.content_type}-${f.record_id}`} className="flex items-start justify-between gap-3 text-xs">
                    <div>
                      <p className="font-medium">{f.title}</p>
                      <p className="text-[var(--hr-destructive)]">{f.error}</p>
                    </div>
                    <XCircle className="h-4 w-4 shrink-0 text-[var(--hr-destructive)]" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {succeeded.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--hr-success)]">
                Published to Neighbourhood Voice ({succeeded.length})
              </p>
              <div className="divide-y divide-[var(--hr-border)] rounded-[10px] border border-[var(--hr-border)]">
                {succeeded.map((s) => (
                  <div
                    key={`${s.content_type}-${s.record_id}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--hr-success)]" />
                      <div className="min-w-0">
                        <p className="truncate font-medium">{s.title}</p>
                        {s.published_url && (
                          <p className="truncate text-[11px] text-[var(--hr-muted)]">{s.published_url}</p>
                        )}
                      </div>
                    </div>
                    {s.published_url && (
                      <a
                        href={s.published_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--hr-forest)] hover:underline"
                      >
                        <span>Open</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hr-border)] px-6 py-4">
          <div className="flex items-center gap-2">
            {succeeded.length > 0 && (
              <button
                type="button"
                onClick={copyLinks}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--hr-border)] px-3.5 text-xs font-medium hover:bg-[var(--hr-warm)]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copied ? "Copied links" : "Copy published links"}</span>
              </button>
            )}
            {failed.length > 0 && (
              <button
                type="button"
                onClick={() => onRetryFailed(failed)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--hr-forest)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--hr-forest-hover)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry failed</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-[8px] border border-[var(--hr-border)] px-4 text-xs font-medium hover:bg-[var(--hr-warm)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
