"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

interface DetailPayload {
  item: {
    id: string;
    content_type: string;
    review_status: string;
    created_at: string;
    updated_at: string;
  };
  title: string;
  publication_status: string | null;
  external_record_id: string | null;
  external_url: string | null;
  current_revision: {
    id: string;
    revision_number: number;
    submission_notes: string | null;
    validation_warnings: string[];
    duplicate_warnings: Array<{ title: string; match_reason: string; confidence: string }>;
    sources: Array<{ id: string; source_url: string; source_title: string | null; verification_status: string }>;
    event_data?: Record<string, unknown>;
    business_data?: Record<string, unknown>;
    offer_data?: Record<string, unknown>;
  } | null;
  revisions: Array<{ id: string; revision_number: number; created_at: string; submission_notes: string | null }>;
  reviews: Array<{
    id: string;
    decision: string;
    reviewer_name: string | null;
    is_policy_auto_approved: boolean;
    feedback: string | null;
    rejection_reason: string | null;
    created_at: string;
  }>;
}

export function ContentDetailPage({ id, backHref, backLabel }: { id: string; backHref: string; backLabel: string }) {
  const [tab, setTab] = useState<"overview" | "sources" | "revisions" | "reviews">("overview");
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery<DetailPayload>({
    queryKey: ["ops-content-detail", id],
    queryFn: async () => {
      const res = await fetch(`/api/ops/content/${id}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Not found");
      return json.data;
    }
  });

  async function handleReviewAction(action: "approve" | "reject" | "request_changes") {
    const body: Record<string, unknown> = { content_item_id: id, action };
    if (action === "reject") {
      const reason = window.prompt("Rejection reason:");
      if (!reason) return;
      body.rejection_reason = reason;
    }
    if (action === "request_changes") {
      const fb = window.prompt("Feedback for the agent:");
      if (!fb) return;
      body.feedback = fb;
    }
    await fetch("/api/ops/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    await queryClient.invalidateQueries({ queryKey: ["ops-content-detail", id] });
  }

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading record...</div>;
  if (error || !data) return <div className="p-6 text-sm text-rose-600">Record not found.</div>;

  const domainData =
    data.current_revision?.event_data ??
    data.current_revision?.business_data ??
    data.current_revision?.offer_data ??
    {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to {backLabel}</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-semibold tracking-tight">{data.title}</h1>
              <StatusBadge status={data.item.review_status} />
              {data.publication_status && <StatusBadge status={data.publication_status} />}
            </div>
            <p className="text-xs text-muted-foreground mt-1 capitalize">
              {data.item.content_type} • Revision #{data.current_revision?.revision_number ?? 1}
              {data.external_record_id ? ` • External ID: ${data.external_record_id}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {["submitted", "under_review"].includes(data.item.review_status) && (
              <>
                <button
                  type="button"
                  onClick={() => handleReviewAction("approve")}
                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewAction("request_changes")}
                  className="rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                >
                  Request Changes
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewAction("reject")}
                  className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                >
                  Reject
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b text-sm">
        {(["overview", "sources", "revisions", "reviews"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3 py-2 capitalize border-b-2 -mb-px transition-colors ${
              tab === t ? "border-primary text-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-lg border bg-card p-4 space-y-4">
            <h2 className="text-sm font-semibold">Structured Information</h2>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {Object.entries(domainData).map(([k, v]) => {
                if (v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) return null;
                return (
                  <div key={k} className="border-b pb-2">
                    <dt className="text-xs text-muted-foreground capitalize">{k.replace(/_/g, " ")}</dt>
                    <dd className="mt-0.5 break-words">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
                  </div>
                );
              })}
            </dl>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border bg-card p-4 space-y-2">
              <h2 className="text-sm font-semibold">Submission Notes</h2>
              <p className="text-xs text-muted-foreground">
                {data.current_revision?.submission_notes || "No submission notes provided."}
              </p>
            </div>

            {(data.current_revision?.duplicate_warnings?.length ?? 0) > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50/50 dark:bg-amber-950/30 p-4 space-y-2">
                <h2 className="text-sm font-semibold text-amber-800 dark:text-amber-300">Duplicate Warnings</h2>
                {data.current_revision?.duplicate_warnings.map((d, i) => (
                  <p key={i} className="text-xs">
                    {d.title} — {d.match_reason} ({d.confidence})
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "sources" && (
        <div className="rounded-lg border bg-card p-4 space-y-3">
          <h2 className="text-sm font-semibold">Source References</h2>
          <div className="divide-y">
            {data.current_revision?.sources.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-medium">{s.source_title || s.source_url}</p>
                  <p className="text-xs text-muted-foreground">Verification: {s.verification_status.replace(/_/g, " ")}</p>
                </div>
                <a
                  href={s.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <span>Open</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "revisions" && (
        <div className="rounded-lg border bg-card p-4 space-y-2">
          <h2 className="text-sm font-semibold">Revision History</h2>
          {data.revisions.map((r) => (
            <div key={r.id} className="rounded-md border p-3 text-sm flex items-center justify-between">
              <div>
                <p className="font-medium">Revision #{r.revision_number}</p>
                <p className="text-xs text-muted-foreground">{r.submission_notes || "No notes"}</p>
              </div>
              <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}

      {tab === "reviews" && (
        <div className="rounded-lg border bg-card p-4 space-y-2">
          <h2 className="text-sm font-semibold">Review History</h2>
          {data.reviews.length === 0 ? (
            <p className="text-xs text-muted-foreground">No reviews recorded yet.</p>
          ) : (
            data.reviews.map((rev) => (
              <div key={rev.id} className="rounded-md border p-3 text-sm space-y-1">
                <div className="flex items-center justify-between">
                  <StatusBadge status={rev.decision} />
                  <span className="text-xs text-muted-foreground">{new Date(rev.created_at).toLocaleString()}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Reviewer: {rev.reviewer_name ?? "System Policy"} {rev.is_policy_auto_approved ? "(Policy Auto-Approved)" : ""}
                </p>
                {rev.feedback && <p className="text-xs">Feedback: {rev.feedback}</p>}
                {rev.rejection_reason && <p className="text-xs text-rose-600">Reason: {rev.rejection_reason}</p>}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
