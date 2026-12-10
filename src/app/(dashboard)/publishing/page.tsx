"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Play, RefreshCw } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

interface PubEntry {
  job: {
    id: string;
    status: string;
    approval_status: string;
    operation_type: string;
    blocked_reason: string | null;
    updated_at: string;
  };
  title: string;
  content_type: string;
  destination: string;
  external_mapping: { external_record_id: string; external_url: string | null } | null;
  attempts: Array<{ id: string; attempt_number: number; status: string; error_message: string | null }>;
}

const TABS = [
  { key: "all", label: "All" },
  { key: "awaiting_approval", label: "Awaiting Approval" },
  { key: "ready", label: "Ready" },
  { key: "in_progress", label: "In Progress" },
  { key: "published", label: "Published" },
  { key: "failed", label: "Failed" },
  { key: "verification_required", label: "Needs Verification" },
  { key: "blocked", label: "Blocked" }
] as const;

export default function PublishingPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<{ jobs: PubEntry[] }>({
    queryKey: ["ops-publishing"],
    queryFn: async () => {
      const res = await fetch("/api/ops/publishing");
      const json = await res.json();
      return json.data;
    }
  });

  const jobs = (data?.jobs ?? []).filter((entry) => {
    const j = entry.job;
    if (tab === "all") return true;
    if (tab === "awaiting_approval") return j.approval_status === "pending";
    if (tab === "ready") return j.status === "queued" && j.approval_status !== "pending" && !j.blocked_reason;
    if (tab === "in_progress") return j.status === "claimed" || j.status === "publishing";
    if (tab === "published") return j.status === "published";
    if (tab === "failed") return j.status === "failed";
    if (tab === "verification_required") return j.status === "verification_required";
    if (tab === "blocked") return Boolean(j.blocked_reason);
    return true;
  });

  async function runAction(payload: Record<string, unknown>) {
    setNotice(null);
    const res = await fetch("/api/ops/publishing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (!json.success) {
      setNotice(json.error?.message || "Operation failed");
      return;
    }
    if (json.data?.simulator_notice) {
      setNotice(json.data.simulator_notice);
    }
    await queryClient.invalidateQueries({ queryKey: ["ops-publishing"] });
    await queryClient.invalidateQueries({ queryKey: ["ops-dashboard"] });
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Website Publishing (W04B)</h1>
        <p className="text-sm text-muted-foreground">
          Manage Neighbourhood Voice publication jobs, dependencies, retries, and reconciliation.
        </p>
      </div>

      {notice && (
        <div className="rounded-md border border-sky-300 bg-sky-50/70 dark:bg-sky-950/30 px-4 py-2.5 text-xs font-medium">
          {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 border-b pb-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === t.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-lg border bg-card overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading publication jobs...</div>
        ) : jobs.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No jobs in this view.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Content</th>
                <th className="px-4 py-3 font-medium">Operation</th>
                <th className="px-4 py-3 font-medium">Approval</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">External Mapping</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {jobs.map((entry) => {
                const j = entry.job;
                const readyToPublish = j.status === "queued" && j.approval_status !== "pending" && !j.blocked_reason;
                return (
                  <tr key={j.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link href={`/publishing/${j.id}`} className="font-medium hover:text-primary hover:underline">
                        {entry.title}
                      </Link>
                      <p className="text-xs text-muted-foreground capitalize">{entry.content_type}</p>
                      {j.blocked_reason && (
                        <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">{j.blocked_reason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize">{j.operation_type}</td>
                    <td className="px-4 py-3 text-xs capitalize">{j.approval_status.replace(/_/g, " ")}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={j.status} />
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {entry.external_mapping ? (
                        <div className="flex items-center gap-1.5">
                          <span>{entry.external_mapping.external_record_id}</span>
                          {entry.external_mapping.external_url && (
                            <a href={entry.external_mapping.external_url} target="_blank" rel="noreferrer" className="text-primary">
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {j.approval_status === "pending" && (
                        <button
                          type="button"
                          onClick={() => runAction({ action: "approve_job", job_id: j.id })}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Approve Release
                        </button>
                      )}
                      {readyToPublish && (
                        <>
                          <button
                            type="button"
                            onClick={() => runAction({ action: "publish_nv", job_id: j.id })}
                            className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:opacity-90"
                            title="Publish to live Neighbourhood Voice Supabase DB"
                          >
                            <Play className="h-3 w-3" />
                            <span>Publish to NV</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => runAction({ action: "simulate_publish", job_id: j.id })}
                            className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                            title="Run Development Simulator"
                          >
                            <span>Dev Simulator</span>
                          </button>
                        </>
                      )}
                      {j.status === "failed" && (
                        <button
                          type="button"
                          onClick={() => runAction({ action: "retry_job", job_id: j.id })}
                          className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
