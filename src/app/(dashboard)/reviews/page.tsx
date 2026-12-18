"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import {
  PREPARATION_STATUS_LABELS,
  PreparationStatus,
  QA_STATUS_LABELS,
  QaStatus,
  WORKFLOW_STATUS_LABELS,
  WorkflowStatus
} from "@/modules/canonical/workflow";
import { Stage2ContentType } from "@/modules/media/cloudinary.service";

interface QaQueueItem {
  id: string;
  content_type: Stage2ContentType;
  title: string;
  status: WorkflowStatus;
  preparation_status: PreparationStatus;
  preparation_version: number;
  qa: {
    status: QaStatus;
    version: number;
    reviewed_at: string | null;
    reviewed_by: string | null;
    notes: string | null;
    invalidated_reason?: string | null;
  };
  description: string | null;
  suburb: string | null;
  image_url: string | null;
  permanent_image_url: string | null;
  source_url: string | null;
  updated_at: string;
}

const QA_BADGE: Record<QaStatus, string> = {
  pending_qa: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300",
  rejected: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300",
  needs_revision: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300"
};

export default function ReviewsPage() {
  const [typeFilter, setTypeFilter] = useState<Stage2ContentType | "all">("all");
  const [qaFilter, setQaFilter] = useState<QaStatus | "all">("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<{ items: QaQueueItem[]; total: number }>({
    queryKey: ["ops-review-queue", typeFilter, qaFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ type: typeFilter, qa_status: qaFilter });
      const res = await fetch(`/api/ops/reviews?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to load QA review queue.");
      }
      return json.data;
    }
  });

  const items = data?.items ?? [];
  const selected =
    items.find((i) => `${i.content_type}:${i.id}` === selectedKey) ?? items[0] ?? null;

  async function submitDecision(action: "approve" | "reject" | "request_changes") {
    if (!selected) return;
    setActionMsg(null);
    if ((action === "reject" || action === "request_changes") && !notes.trim()) {
      setActionMsg("Please enter review notes before rejecting or requesting changes.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/ops/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: selected.content_type,
          id: selected.id,
          action,
          notes: notes.trim() || undefined
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setActionMsg(`Error: ${json.error?.message || "QA decision failed."}`);
        return;
      }
      setNotes("");
      setActionMsg(`Recorded QA ${action.replace("_", " ")} for "${selected.title}" (v${selected.preparation_version}).`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["ops-review-queue"] }),
        queryClient.invalidateQueries({ queryKey: ["stage2-list"] }),
        queryClient.invalidateQueries({ queryKey: ["canonical"] }),
        queryClient.invalidateQueries({ queryKey: ["ops-audit"] })
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Independent Quality Assurance</h1>
          <p className="text-sm text-muted-foreground">
            Verify prepared Events, Business Profiles, and Offers before Stage 3 publishing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by content type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as Stage2ContentType | "all")}
            className="h-9 rounded-lg border bg-card px-3 text-xs font-medium"
          >
            <option value="all">All types</option>
            <option value="event">Events</option>
            <option value="business">Business Profiles</option>
            <option value="offer">Offers</option>
          </select>
          <select
            aria-label="Filter by QA status"
            value={qaFilter}
            onChange={(e) => setQaFilter(e.target.value as QaStatus | "all")}
            className="h-9 rounded-lg border bg-card px-3 text-xs font-medium"
          >
            <option value="all">All QA statuses</option>
            <option value="pending_qa">Pending QA</option>
            <option value="approved">QA Approved</option>
            <option value="needs_revision">Needs Revision</option>
            <option value="rejected">QA Rejected</option>
          </select>
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-lg border bg-card px-4 py-2.5 text-sm">{actionMsg}</div>
      )}

      {isLoading ? (
        <div className="p-8 text-sm text-muted-foreground">Loading QA review queue...</div>
      ) : error ? (
        <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50/60 p-4 text-sm text-rose-700">
          {error instanceof Error ? error.message : "Failed to load QA queue."}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          No records match the current QA filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            {items.map((item) => {
              const key = `${item.content_type}:${item.id}`;
              const active = selected && `${selected.content_type}:${selected.id}` === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedKey(key)}
                  className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                    active ? "border-primary bg-primary/5" : "bg-card hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{item.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.content_type.toUpperCase()} • v{item.preparation_version} •{" "}
                        {PREPARATION_STATUS_LABELS[item.preparation_status]}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${QA_BADGE[item.qa.status]}`}
                    >
                      {QA_STATUS_LABELS[item.qa.status]}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="space-y-5 rounded-xl border bg-card p-5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold">{selected.title}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selected.content_type.toUpperCase()} • Workflow: {WORKFLOW_STATUS_LABELS[selected.status]} •
                    Prep: {PREPARATION_STATUS_LABELS[selected.preparation_status]} (v{selected.preparation_version})
                  </p>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${QA_BADGE[selected.qa.status]}`}>
                  {QA_STATUS_LABELS[selected.qa.status]}
                </span>
              </div>

              {selected.qa.invalidated_reason && (
                <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-900">
                  Prior QA approval invalidated: {selected.qa.invalidated_reason}
                </div>
              )}

              {(selected.permanent_image_url || selected.image_url) && (
                <img
                  src={selected.permanent_image_url || selected.image_url || ""}
                  alt={selected.title}
                  className="max-h-56 w-full rounded-lg object-cover border"
                />
              )}

              <div className="space-y-2 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Description</p>
                <p className="whitespace-pre-wrap leading-relaxed">{selected.description || "No description provided."}</p>
              </div>

              <div className="grid grid-cols-1 gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                <div>Suburb: <span className="font-medium text-foreground">{selected.suburb || "—"}</span></div>
                <div>
                  Source:{" "}
                  {selected.source_url ? (
                    <a href={selected.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      <span>Open link</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : "—"}
                </div>
                {selected.qa.reviewed_by && (
                  <div className="sm:col-span-2">
                    Last QA: <span className="font-medium text-foreground">{selected.qa.reviewed_by}</span>
                    {selected.qa.reviewed_at ? ` at ${new Date(selected.qa.reviewed_at).toLocaleString()}` : ""}
                    {selected.qa.notes ? ` — "${selected.qa.notes}"` : ""}
                  </div>
                )}
              </div>

              <div className="space-y-3 border-t pt-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    QA Review Notes
                  </span>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Record verification notes or required changes..."
                    className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitDecision("approve")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Approve QA (v{selected.preparation_version})</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitDecision("request_changes")}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50"
                  >
                    <span>Request Changes</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitDecision("reject")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
