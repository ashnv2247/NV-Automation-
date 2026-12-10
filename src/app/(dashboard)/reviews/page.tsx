"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

interface QueueItem {
  item: { id: string; content_type: string; review_status: string; updated_at: string };
  title: string;
  current_revision: {
    revision_number: number;
    submission_notes: string | null;
    validation_warnings: string[];
    duplicate_warnings: Array<{ title: string; match_reason: string; confidence: string }>;
    sources: Array<{ id: string; source_url: string; source_title: string | null; verification_status: string }>;
    event_data?: Record<string, unknown>;
    business_data?: Record<string, unknown>;
    offer_data?: Record<string, unknown>;
  } | null;
}

export default function ReviewsPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<{ items: QueueItem[] }>({
    queryKey: ["ops-review-queue"],
    queryFn: async () => {
      const res = await fetch("/api/ops/reviews");
      const json = await res.json();
      return json.data;
    }
  });

  const items = data?.items ?? [];
  const selected = items.find((i) => i.item.id === selectedId) ?? items[0] ?? null;

  async function submitDecision(action: "approve" | "reject" | "request_changes") {
    if (!selected) return;
    setActionMsg(null);
    const body: Record<string, unknown> = { content_item_id: selected.item.id, action };
    if (action === "reject") {
      if (!feedback.trim()) {
        setActionMsg("Please enter a rejection reason in the notes box before rejecting.");
        return;
      }
      body.rejection_reason = feedback.trim();
    } else if (action === "request_changes") {
      if (!feedback.trim()) {
        setActionMsg("Please enter feedback in the notes box before requesting changes.");
        return;
      }
      body.feedback = feedback.trim();
    } else if (feedback.trim()) {
      body.feedback = feedback.trim();
    }

    const res = await fetch("/api/ops/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const json = await res.json();
    if (!json.success) {
      setActionMsg(json.error?.message || "Action failed");
      return;
    }

    setFeedback("");
    setSelectedId(null);
    setActionMsg(`Recorded ${action.replace("_", " ")} for "${selected.title}".`);
    await queryClient.invalidateQueries({ queryKey: ["ops-review-queue"] });
    await queryClient.invalidateQueries({ queryKey: ["ops-dashboard"] });
  }

  const domainData =
    selected?.current_revision?.event_data ??
    selected?.current_revision?.business_data ??
    selected?.current_revision?.offer_data ??
    {};

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Human Review Queue</h1>
        <p className="text-sm text-muted-foreground">
          Inspect W01 agent submissions, verify source evidence, and approve or request revisions.
        </p>
      </div>

      {actionMsg && (
        <div className="rounded-md border bg-card px-4 py-2.5 text-sm">{actionMsg}</div>
      )}

      {isLoading ? (
        <div className="p-8 text-sm text-muted-foreground">Loading review queue...</div>
      ) : items.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">
          All submissions have been reviewed.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Queue */}
          <div className="lg:col-span-4 rounded-lg border bg-card divide-y max-h-[75vh] overflow-y-auto">
            {items.map((entry) => {
              const isSelected = selected?.item.id === entry.item.id;
              return (
                <button
                  key={entry.item.id}
                  type="button"
                  onClick={() => setSelectedId(entry.item.id)}
                  className={`w-full text-left p-3.5 hover:bg-muted/40 transition-colors ${
                    isSelected ? "bg-primary/5 border-l-2 border-l-primary" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium truncate">{entry.title}</span>
                    <StatusBadge status={entry.item.review_status} />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 capitalize">
                    {entry.item.content_type} • Rev #{entry.current_revision?.revision_number ?? 1}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Center & Right Preview + Actions */}
          {selected && (
            <div className="lg:col-span-8 space-y-4">
              <div className="rounded-lg border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <h2 className="text-lg font-semibold">{selected.title}</h2>
                    <p className="text-xs text-muted-foreground capitalize">
                      {selected.item.content_type} • Revision #{selected.current_revision?.revision_number ?? 1}
                    </p>
                  </div>
                  <StatusBadge status={selected.item.review_status} />
                </div>

                {(selected.current_revision?.duplicate_warnings?.length ?? 0) > 0 && (
                  <div className="rounded-md border border-amber-300 bg-amber-50/60 dark:bg-amber-950/30 p-3 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="h-4 w-4" />
                      <span>Suspected Duplicate Candidates</span>
                    </div>
                    {selected.current_revision?.duplicate_warnings.map((d, i) => (
                      <p key={i}>
                        {d.title} — {d.match_reason} ({d.confidence})
                      </p>
                    ))}
                  </div>
                )}

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  {Object.entries(domainData).map(([k, v]) => {
                    if (v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) return null;
                    return (
                      <div key={k} className="border-b pb-1.5">
                        <dt className="text-xs text-muted-foreground capitalize">{k.replace(/_/g, " ")}</dt>
                        <dd className="mt-0.5 break-words text-xs sm:text-sm">
                          {typeof v === "object" ? JSON.stringify(v) : String(v)}
                        </dd>
                      </div>
                    );
                  })}
                </dl>

                <div className="space-y-2 pt-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Source Evidence ({selected.current_revision?.sources.length ?? 0})
                  </h3>
                  {selected.current_revision?.sources.map((s) => (
                    <div key={s.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
                      <span className="truncate">{s.source_title || s.source_url}</span>
                      <a href={s.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline ml-2 shrink-0">
                        <span>Verify</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))}
                </div>
              </div>

              {/* Review Decision Panel */}
              <div className="rounded-lg border bg-card p-4 space-y-3">
                <label className="block text-xs font-medium text-muted-foreground">
                  Reviewer Notes / Change Request Feedback / Rejection Reason
                  <textarea
                    rows={3}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Enter feedback for the agent or reason for rejection..."
                    className="mt-1.5 w-full rounded-md border bg-background p-2.5 text-sm text-foreground"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => submitDecision("approve")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Approve Submission</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => submitDecision("request_changes")}
                    className="inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-medium hover:bg-muted"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    <span>Request Changes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => submitDecision("reject")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700"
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
