"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ColDef } from "ag-grid-community";
import { ExternalLink, Play, RefreshCw } from "lucide-react";
import { OpsGrid } from "@/components/ui/ops-grid";
import { StatusBadge } from "@/components/ui/status-badge";

interface PubEntry {
  job: { id: string; status: string; approval_status: string; operation_type: string; blocked_reason: string | null; updated_at: string };
  title: string;
  content_type: string;
  destination: string;
  external_mapping: { external_record_id: string; external_url: string | null } | null;
  attempts: Array<{ id: string; attempt_number: number; status: string; error_message: string | null }>;
}

const TABS = [
  { key: "all", label: "All" }, { key: "awaiting_approval", label: "Awaiting Approval" },
  { key: "ready", label: "Ready" }, { key: "in_progress", label: "In Progress" },
  { key: "published", label: "Published" }, { key: "failed", label: "Failed" },
  { key: "verification_required", label: "Needs Verification" }, { key: "blocked", label: "Blocked" }
] as const;

export default function PublishingPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery<{ jobs: PubEntry[] }>({
    queryKey: ["ops-publishing"],
    queryFn: async () => {
      const response = await fetch("/api/ops/publishing");
      const body = await response.json();
      if (!body.success) throw new Error(body.error?.message ?? "Could not load publication jobs.");
      return body.data;
    }
  });
  const jobs = (data?.jobs ?? []).filter(({ job }) => {
    if (tab === "all") return true;
    if (tab === "awaiting_approval") return job.approval_status === "pending";
    if (tab === "ready") return job.status === "queued" && job.approval_status !== "pending" && !job.blocked_reason;
    if (tab === "in_progress") return job.status === "claimed" || job.status === "publishing";
    if (tab === "blocked") return Boolean(job.blocked_reason);
    return job.status === tab;
  });

  async function runAction(payload: Record<string, unknown>) {
    setNotice(null);
    const response = await fetch("/api/ops/publishing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const body = await response.json();
    if (!body.success) { setNotice(body.error?.message ?? "Operation failed."); return; }
    if (body.data?.simulator_notice) setNotice(body.data.simulator_notice);
    await queryClient.invalidateQueries({ queryKey: ["ops-publishing"] });
    await queryClient.invalidateQueries({ queryKey: ["ops-dashboard"] });
  }

  const columns: ColDef<PubEntry>[] = [
    { headerName: "Content", valueGetter: p => p.data?.title, flex: 2, minWidth: 230,
      cellRenderer: (p: { data?: PubEntry }) => p.data && <div className="leading-tight"><Link href={`/publishing/${p.data.job.id}`} className="font-medium text-primary hover:underline">{p.data.title}</Link><div className="text-xs text-muted-foreground">{p.data.content_type}{p.data.job.blocked_reason ? ` · ${p.data.job.blocked_reason}` : ""}</div></div> },
    { headerName: "Operation", valueGetter: p => p.data?.job.operation_type, minWidth: 130 },
    { headerName: "Approval", valueGetter: p => p.data?.job.approval_status, minWidth: 160, valueFormatter: p => String(p.value ?? "").replaceAll("_", " ") },
    { headerName: "Status", valueGetter: p => p.data?.job.status, minWidth: 150, cellRenderer: (p: { data?: PubEntry }) => p.data ? <StatusBadge status={p.data.job.status} /> : null },
    { headerName: "External mapping", valueGetter: p => p.data?.external_mapping?.external_record_id ?? "", flex: 1, minWidth: 170,
      cellRenderer: (p: { data?: PubEntry }) => p.data?.external_mapping ? <div className="flex items-center gap-2"><span>{p.data.external_mapping.external_record_id}</span>{p.data.external_mapping.external_url && <a href={p.data.external_mapping.external_url} target="_blank" rel="noreferrer" className="text-primary" aria-label="Open external record"><ExternalLink className="h-4 w-4" /></a>}</div> : "—" },
    { headerName: "Actions", sortable: false, filter: false, minWidth: 340, flex: 1.5,
      cellRenderer: (p: { data?: PubEntry }) => {
        if (!p.data) return null;
        const job = p.data.job;
        const ready = job.status === "queued" && job.approval_status !== "pending" && !job.blocked_reason;
        return <div className="flex h-full items-center gap-1.5">
          {job.approval_status === "pending" && <button onClick={() => runAction({ action: "approve_job", job_id: job.id })} className="rounded bg-emerald-600 px-2 py-1 text-xs text-white">Approve release</button>}
          {ready && <><button onClick={() => runAction({ action: "publish_nv", job_id: job.id })} className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-xs text-primary-foreground"><Play className="h-3 w-3" /> Publish to NV</button><button onClick={() => runAction({ action: "simulate_publish", job_id: job.id })} className="rounded border px-2 py-1 text-xs">Dev simulator</button></>}
          {job.status === "failed" && <button onClick={() => runAction({ action: "retry_job", job_id: job.id })} className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs"><RefreshCw className="h-3 w-3" /> Retry</button>}
        </div>;
      } }
  ];

  return <div className="space-y-4">
    <div><h1 className="text-2xl font-semibold tracking-tight">Website Publishing (W04B)</h1><p className="text-sm text-muted-foreground">Manage publication jobs, dependencies, retries, and reconciliation.</p></div>
    {notice && <p role="status" className="rounded-md border border-sky-300 bg-sky-50/70 px-4 py-2.5 text-xs dark:bg-sky-950/30">{notice}</p>}
    <div className="flex flex-wrap gap-1.5 border-b pb-2">{TABS.map(item => <button key={item.key} type="button" onClick={() => setTab(item.key)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === item.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>{item.label}</button>)}</div>
    {isLoading && <p className="text-sm text-muted-foreground">Loading publication jobs…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
    <OpsGrid rows={jobs} columns={columns} height={500} />
  </div>;
}
