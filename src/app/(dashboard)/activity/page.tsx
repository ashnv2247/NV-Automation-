"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

interface AuditEntry {
  id: string;
  actor_type: string;
  actor_label: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  created_at: string;
}

export default function ActivityPage() {
  const [actorType, setActorType] = useState("");
  const [actionFilter, setActionFilter] = useState("");

  const { data, isLoading } = useQuery<{ logs: AuditEntry[] }>({
    queryKey: ["ops-audit", actorType, actionFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (actorType) params.set("actor_type", actorType);
      if (actionFilter) params.set("action", actionFilter);
      const res = await fetch(`/api/ops/audit?${params.toString()}`);
      const json = await res.json();
      return json.data;
    }
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Activity &amp; Audit History</h1>
        <p className="text-sm text-muted-foreground">
          Immutable operational trail across human operators, Muse agents, and system policies.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <select
          aria-label="Filter by actor type"
          value={actorType}
          onChange={(e) => setActorType(e.target.value)}
          className="rounded-md border bg-card px-3 py-2 text-sm"
        >
          <option value="">All actors</option>
          <option value="human">Human</option>
          <option value="agent">Agent</option>
          <option value="system">System</option>
        </select>
        <input
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          placeholder="Filter by action (e.g. content.approved)"
          className="rounded-md border bg-card px-3 py-2 text-sm flex-1"
        />
      </div>

      <div className="rounded-lg border bg-card overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading audit logs...</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(data?.logs ?? []).map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    <span className="font-medium">{log.actor_label}</span>{" "}
                    <span className="text-muted-foreground">({log.actor_type})</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs font-mono">{log.action}</td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {log.resource_type} {log.resource_id ? `• ${log.resource_id.slice(0, 8)}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
