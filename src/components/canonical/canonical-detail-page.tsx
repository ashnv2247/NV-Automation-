"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle
} from "lucide-react";
import { WorkflowStatusBadge } from "@/components/ui/workflow-status-badge";
import { useWorkflowRealtime } from "@/hooks/use-workflow-realtime";
import type {
  CanonicalContentType,
  TimelineEntry,
  UnifiedWorkflowStatus
} from "@/modules/canonical/workflow-contract";
import type { DerivedMediaStatus } from "@/modules/media/media-status";
import type { QaSummary } from "@/types/human-review";

interface DetailResponse {
  content_type: CanonicalContentType;
  record: Record<string, unknown> & {
    id: string;
    title?: string;
    business_name?: string;
    description?: string | null;
    short_description?: string | null;
    suburb?: string | null;
    category?: string | null;
    business_category?: string | null;
    source_url?: string | null;
    image_url?: string | null;
    permanent_image_url?: string | null;
    stored_image_url?: string | null;
    image_public_id?: string | null;
    is_published?: boolean;
    published_url?: string | null;
    published_at?: string | null;
    external_record_id?: string | null;
    last_publish_error?: string | null;
    original_snapshot?: Record<string, unknown> | null;
    review_notes?: string | null;
    updated_by?: string | null;
    created_at: string;
    updated_at: string;
  };
  workflow: {
    workflow_status: UnifiedWorkflowStatus;
    source: "workflow_status" | "compatibility_adapter";
    is_ambiguous: boolean;
    label: string;
    description: string;
    responsible_agent: string;
    is_terminal: boolean;
    is_processing: boolean;
    is_error: boolean;
    available_actions: string[];
  };
  media: DerivedMediaStatus;
  versions: {
    current_preparation_version: number;
    qa_reviewed_version: number | null;
    human_approved_version: number | null;
  };
  qa: QaSummary;
  timeline: {
    entries: TimelineEntry[];
    missingNotes: string[];
  };
}

function formatAu(iso?: string | null): string {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Sydney"
  });
}

export function CanonicalDetailPage({
  type,
  id,
  backHref,
  backLabel
}: {
  type: CanonicalContentType;
  id: string;
  backHref: string;
  backLabel: string;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const queryKeys = useMemo(() => [["canonical-detail", type, id], ["workflow-summary"]], [type, id]);
  useWorkflowRealtime(queryKeys, 30_000);

  const { data, isLoading, error } = useQuery<DetailResponse>({
    queryKey: ["canonical-detail", type, id],
    queryFn: async () => {
      const res = await fetch(`/api/ops/canonical/${type}/${id}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Record not found.");
      }
      return json.data;
    }
  });

  async function runTransition(
    targetStatus: UnifiedWorkflowStatus,
    opts?: { invokePublish?: boolean; requireReason?: string; notes?: string }
  ) {
    if (!data) return;
    let reason: string | undefined;
    if (opts?.requireReason) {
      const input = window.prompt(opts.requireReason);
      if (!input?.trim()) return;
      reason = input.trim();
    }
    if (targetStatus === "approved_for_publishing" && !window.confirm("Approve this exact reviewed version for website publishing?")) {
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/ops/workflow/transition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          id,
          target_status: targetStatus,
          expected_version: data.versions.current_preparation_version,
          reason,
          notes: opts?.notes,
          invoke_publish: opts?.invokePublish
        })
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setFeedback({ tone: "error", text: json.error?.message || "Action failed." });
        return;
      }
      setFeedback({
        tone: "ok",
        text: json.data?.reconciled
          ? "Reconciled with existing live Neighbourhood Voice post."
          : `Updated workflow stage to ${targetStatus.replaceAll("_", " ")}.`
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["canonical-detail", type, id] }),
        queryClient.invalidateQueries({ queryKey: ["workflow-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["canonical"] })
      ]);
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4 p-2">
        <div className="h-8 w-48 animate-pulse rounded bg-muted" />
        <div className="h-44 animate-pulse rounded-2xl bg-muted/60" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border bg-card p-6">
        <p className="text-sm text-rose-600">{error instanceof Error ? error.message : "Record not found."}</p>
        <Link href={backHref} className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {backLabel}
        </Link>
      </div>
    );
  }

  const rec = data.record;
  const title = type === "business" ? String(rec.business_name ?? "Untitled") : String(rec.title ?? "Untitled");
  const wf = data.workflow;
  const imgUrl = data.media.state === "available" && !imgFailed ? data.media.url : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <Link href={backHref} className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to {backLabel}</span>
      </Link>

      {/* Header */}
      <header className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-sm lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <WorkflowStatusBadge status={wf.workflow_status} />
            <span className="rounded-full border bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium capitalize text-muted-foreground">
              {type}
            </span>
            {wf.source === "compatibility_adapter" && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
                Compatibility adapter
              </span>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          <p className="text-sm text-muted-foreground">{wf.description}</p>
          <p className="text-xs text-muted-foreground">
            Responsible: <strong className="text-foreground">{wf.responsible_agent}</strong>
            {rec.suburb ? ` · ${rec.suburb}` : ""}
            {rec.updated_by ? ` · Last updated by ${rec.updated_by}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {wf.available_actions.includes("approve_and_post") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runTransition("approved_for_publishing", { invokePublish: true })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Approve &amp; Post</span>
            </button>
          )}
          {wf.available_actions.includes("retry_publish") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runTransition("publishing", { invokePublish: true })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reconcile &amp; Retry Publish</span>
            </button>
          )}
          {wf.available_actions.includes("request_revision") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runTransition("needs_revision", { requireReason: "Enter revision instructions for A5 — Content Preparation:" })}
              className="inline-flex items-center gap-1.5 rounded-xl border bg-card px-3.5 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Request Revision</span>
            </button>
          )}
          {wf.available_actions.includes("reject") && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runTransition("rejected", { requireReason: "Enter permanent rejection reason:" })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-card px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Reject</span>
            </button>
          )}
        </div>
      </header>

      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.tone === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Version Triad & Publishing Status */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4 text-xs">
          <span className="text-muted-foreground">Preparation Version</span>
          <strong className="mt-1 block text-lg tabular-nums">v{data.versions.current_preparation_version}</strong>
        </div>
        <div className="rounded-xl border bg-card p-4 text-xs">
          <span className="text-muted-foreground">QA-Reviewed Version (A6)</span>
          <strong className="mt-1 block text-lg tabular-nums">
            {data.versions.qa_reviewed_version != null ? `v${data.versions.qa_reviewed_version}` : "—"}
          </strong>
        </div>
        <div className="rounded-xl border bg-card p-4 text-xs">
          <span className="text-muted-foreground">Human-Approved Version</span>
          <strong className="mt-1 block text-lg tabular-nums">
            {data.versions.human_approved_version != null ? `v${data.versions.human_approved_version}` : "—"}
          </strong>
        </div>
        <div className="rounded-xl border bg-card p-4 text-xs">
          <span className="text-muted-foreground">Media Indicator</span>
          <strong
            className={`mt-1 block text-sm ${
              data.media.state === "available" && !imgFailed
                ? "text-emerald-700 dark:text-emerald-300"
                : data.media.state === "missing"
                  ? "text-muted-foreground"
                  : "text-rose-600 dark:text-rose-300"
            }`}
          >
            {data.media.state === "available" && imgFailed ? "Media unavailable" : data.media.label}
            {data.media.state === "available" && !imgFailed && data.media.isCloudinary ? " · Cloudinary" : ""}
          </strong>
        </div>
      </div>

      {/* Publishing Status Panel */}
      <section className="rounded-2xl border bg-card p-5 space-y-2 text-xs">
        <h2 className="text-sm font-semibold">Website Publishing Status</h2>
        {rec.is_published && rec.published_url ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-800/60 dark:bg-emerald-950/30">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4" /> Successfully published
              </p>
              <p className="text-muted-foreground">
                Published: {formatAu(rec.published_at)}
                {rec.external_record_id ? ` · External ID: ${rec.external_record_id}` : ""}
              </p>
            </div>
            <a
              href={rec.published_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 hover:underline dark:text-emerald-200"
            >
              <span>View live on Neighbourhood Voice</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ) : rec.last_publish_error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 dark:border-rose-800/60 dark:bg-rose-950/30">
            <p className="inline-flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-200">
              <AlertCircle className="h-4 w-4" /> Publication failed
            </p>
            <p className="mt-1 text-rose-700 dark:text-rose-300">{rec.last_publish_error}</p>
            <p className="mt-1 text-muted-foreground">Last attempt: {formatAu(rec.updated_at)}</p>
          </div>
        ) : wf.workflow_status === "publishing" ? (
          <p className="text-indigo-700 dark:text-indigo-300">Publication in progress...</p>
        ) : (
          <p className="text-muted-foreground">Awaiting publication (requires A6 Quality Assurance and Human Review approval).</p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Prepared vs Original Content + Media */}
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-2xl border bg-card p-5 space-y-4">
            <h2 className="text-sm font-semibold">Prepared Content &amp; Media</h2>
            {imgUrl ? (
              <img
                src={imgUrl}
                alt={title}
                onError={() => setImgFailed(true)}
                className="max-h-72 w-full rounded-xl border object-cover"
              />
            ) : (
              <div className="flex h-36 items-center justify-center rounded-xl border border-dashed bg-muted/30 text-xs text-muted-foreground">
                {data.media.state === "available" && imgFailed ? "Media unavailable" : data.media.label}
              </div>
            )}
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
              {rec.description || rec.short_description || "No description provided yet."}
            </p>
            {rec.source_url && (
              <a
                href={rec.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <span>Source: {rec.source_url}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </section>

          <section className="rounded-2xl border bg-card p-5 space-y-3">
            <h2 className="text-sm font-semibold">Original Research Snapshot</h2>
            {rec.original_snapshot ? (
              <pre className="max-h-64 overflow-auto rounded-xl border bg-muted/30 p-3.5 text-[11px] leading-relaxed">
                {JSON.stringify(rec.original_snapshot, null, 2)}
              </pre>
            ) : (
              <p className="text-xs text-muted-foreground">
                No separate original research snapshot was persisted for this record.
              </p>
            )}
          </section>

          {data.qa.checks.length > 0 && (
            <section className="rounded-2xl border bg-card p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4 text-violet-600" />
                  A6 — Quality Assurance Findings
                </h2>
                {data.qa.score !== null && (
                  <strong className="tabular-nums">{data.qa.score}/100</strong>
                )}
              </div>
              {data.qa.checks.map((c, idx) => (
                <div key={idx} className="flex items-start gap-2 pt-1">
                  {c.status === "passed" ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 text-amber-600" />
                  )}
                  <div>
                    <p className="font-medium">{c.label}</p>
                    {c.note && <p className="text-muted-foreground">{c.note}</p>}
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>

        {/* Factual Workflow Timeline */}
        <aside className="rounded-2xl border bg-card p-5 space-y-4 h-fit">
          <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <Clock className="h-4 w-4 text-muted-foreground" />
            Workflow Timeline
          </h2>

          {data.timeline.entries.length > 0 ? (
            <ol className="space-y-4 border-l pl-4 text-xs">
              {data.timeline.entries.map((entry) => (
                <li key={entry.id} className="relative space-y-0.5">
                  <span
                    className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-card ${
                      entry.tone === "success"
                        ? "bg-emerald-500"
                        : entry.tone === "error"
                          ? "bg-rose-500"
                          : entry.tone === "warning"
                            ? "bg-amber-500"
                            : "bg-sky-500"
                    }`}
                  />
                  <p className="font-semibold text-foreground">{entry.label}</p>
                  <p className="text-muted-foreground">{entry.actor}</p>
                  <p className="text-[11px] text-muted-foreground">{formatAu(entry.timestamp)}</p>
                  {entry.detail && <p className="pt-0.5 text-foreground/85 break-words">{entry.detail}</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-muted-foreground">No persisted timeline events recorded.</p>
          )}

          {data.timeline.missingNotes.length > 0 && (
            <div className="rounded-lg border border-dashed bg-muted/30 p-3 text-[11px] text-muted-foreground space-y-1">
              {data.timeline.missingNotes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
