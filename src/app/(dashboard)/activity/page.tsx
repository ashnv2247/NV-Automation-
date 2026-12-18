"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ColDef } from "ag-grid-community";
import { OpsGrid } from "@/components/ui/ops-grid";

interface AuditEntry {
  id: string;
  actor_type: string;
  actor_label: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  before_data?: Record<string, unknown> | null;
  after_data?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
  created_at: string;
}

const columns: ColDef<AuditEntry>[] = [
  { field: "created_at", headerName: "Timestamp", minWidth: 185, valueFormatter: p => p.value ? new Date(String(p.value)).toLocaleString() : "" },
  { field: "actor_label", headerName: "Actor", minWidth: 165, flex: 1, cellRenderer: (p: { data?: AuditEntry }) => p.data ? `${p.data.actor_label} (${p.data.actor_type})` : "" },
  { field: "action", headerName: "Action", minWidth: 180, flex: 1 },
  {
    headerName: "Transition / Outcome",
    minWidth: 210,
    flex: 1.2,
    cellRenderer: (p: { data?: AuditEntry }) => {
      if (!p.data) return "";
      const prev = p.data.before_data?.status ? String(p.data.before_data.status) : null;
      const next = p.data.after_data?.status ? String(p.data.after_data.status) : null;
      const outcome = p.data.metadata?.outcome ? String(p.data.metadata.outcome) : null;
      const err = p.data.metadata?.failure_reason ? String(p.data.metadata.failure_reason) : null;
      const parts = [prev && next ? `${prev} → ${next}` : next ?? prev, outcome, err].filter(Boolean);
      return parts.join(" · ") || "—";
    }
  },
  { field: "resource_type", headerName: "Resource", minWidth: 165, flex: 1, cellRenderer: (p: { data?: AuditEntry }) => p.data ? `${p.data.resource_type}${p.data.resource_id ? ` · ${p.data.resource_id.slice(0, 8)}` : ""}` : "" }
];

export default function ActivityPage() {
  const [actorType, setActorType] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const { data, isLoading, error } = useQuery<{ logs: AuditEntry[] }>({
    queryKey: ["ops-audit", actorType, actionFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (actorType) params.set("actor_type", actorType);
      if (actionFilter) params.set("action", actionFilter);
      const response = await fetch(`/api/ops/audit?${params.toString()}`);
      const body = await response.json();
      if (!body.success) throw new Error(body.error?.message ?? "Could not load audit logs.");
      return body.data;
    }
  });

  return <div className="space-y-4">
    <div><h1 className="text-2xl font-semibold tracking-tight">Activity &amp; Audit History</h1><p className="text-sm text-muted-foreground">Operational activity across human operators, Muse agents, and system policies.</p></div>
    <div className="flex flex-col gap-3 sm:flex-row">
      <select aria-label="Filter by actor type" value={actorType} onChange={event => setActorType(event.target.value)} className="rounded-md border bg-card px-3 py-2 text-sm"><option value="">All actors</option><option value="human">Human</option><option value="agent">Agent</option><option value="system">System</option></select>
      <input value={actionFilter} onChange={event => setActionFilter(event.target.value)} placeholder="Filter by action" className="flex-1 rounded-md border bg-card px-3 py-2 text-sm" />
    </div>
    {isLoading && <p className="text-sm text-muted-foreground">Loading audit logs…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
    <OpsGrid rows={data?.logs ?? []} columns={columns} />
  </div>;
}
