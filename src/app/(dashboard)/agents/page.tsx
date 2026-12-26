"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Key, Plus, ShieldOff } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

interface AgentEntry {
  id: string;
  agent_code: string;
  name: string;
  description: string | null;
  provider: string;
  workflow_code: string;
  status: "active" | "disabled";
  permissions: string[];
  last_activity_at: string | null;
  assigned_social_count?: number;
  credentials: Array<{
    id: string;
    credential_prefix: string;
    name: string;
    revoked_at: string | null;
    last_used_at: string | null;
  }>;
}

type SeriesFilter = "all" | "a_series" | "b_series";

export default function AgentsPage() {
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [credName, setCredName] = useState("Primary Runtime Key");
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>("all");
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<{ agents: AgentEntry[] }>({
    queryKey: ["ops-agents"],
    queryFn: async () => {
      const res = await fetch("/api/ops/agents", { cache: "no-store" });
      const json = await res.json();
      return json.data;
    }
  });

  const filteredAgents = useMemo(() => {
    const list = data?.agents ?? [];
    if (seriesFilter === "b_series") {
      return list.filter((a) => a.workflow_code === "B_SOCIAL" || /^B\d+$/i.test(a.agent_code));
    }
    if (seriesFilter === "a_series") {
      return list.filter((a) => a.workflow_code !== "B_SOCIAL" && !/^B\d+$/i.test(a.agent_code));
    }
    return list;
  }, [data?.agents, seriesFilter]);

  async function generateKey(agentId: string) {
    setRevealedSecret(null);
    const res = await fetch("/api/ops/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_credential",
        agent_id: agentId,
        name: credName,
        expires_in_days: 90
      })
    });
    const json = await res.json();
    if (json.success) {
      setRevealedSecret(json.data.plain_secret);
      setSelectedAgentId(null);
      await queryClient.invalidateQueries({ queryKey: ["ops-agents"] });
    }
  }

  async function revokeKey(credentialId: string) {
    await fetch("/api/ops/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke_credential", credential_id: credentialId })
    });
    await queryClient.invalidateQueries({ queryKey: ["ops-agents"] });
  }

  async function toggleAgent(agent: AgentEntry) {
    await fetch("/api/ops/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "set_status",
        agent_id: agent.id,
        status: agent.status === "active" ? "disabled" : "active"
      })
    });
    await queryClient.invalidateQueries({ queryKey: ["ops-agents"] });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agents &amp; Credentials</h1>
          <p className="text-sm text-muted-foreground">
            Manage A-Series (Muse) and B-Series (Gemini Social Media) agent identities, permissions, and credentials.
          </p>
        </div>

        <div className="inline-flex rounded-lg border bg-card p-1 text-xs">
          {(
            [
              { key: "all", label: "All Agents" },
              { key: "a_series", label: "A-Series (Website)" },
              { key: "b_series", label: "B-Series (Social Media)" }
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSeriesFilter(tab.key)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                seriesFilter === tab.key
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {revealedSecret && (
        <div className="rounded-lg border border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-1">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            New API Credential Created (Shown Once — Copy Now)
          </p>
          <code className="block rounded bg-background px-3 py-2 text-xs font-mono border select-all">
            {revealedSecret}
          </code>
        </div>
      )}

      {isLoading ? (
        <div className="p-6 text-sm text-muted-foreground">Loading agents...</div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredAgents.map((agent) => (
            <div key={agent.id} className="rounded-lg border bg-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Bot className="mt-0.5 h-5 w-5 text-primary shrink-0" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/agents/${agent.id}`} className="text-base font-semibold hover:underline">
                        {agent.name}
                      </Link>
                      {typeof agent.assigned_social_count === "number" && agent.assigned_social_count > 0 && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                          {agent.assigned_social_count} assigned posts
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {agent.agent_code} • Provider: {agent.provider} • Workflow: {agent.workflow_code}
                      {agent.last_activity_at
                        ? ` • Last activity: ${new Date(agent.last_activity_at).toLocaleString("en-AU", { timeZone: "Australia/Sydney" })}`
                        : ""}
                    </p>
                    {agent.description && (
                      <p className="mt-1 text-xs text-muted-foreground">{agent.description}</p>
                    )}
                    {Array.isArray(agent.permissions) && agent.permissions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {agent.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                          >
                            {perm}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={agent.status} />
                  <button
                    type="button"
                    onClick={() => toggleAgent(agent)}
                    className="rounded-md border px-2.5 py-1 text-xs hover:bg-muted"
                  >
                    {agent.status === "active" ? "Disable" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAgentId(selectedAgentId === agent.id ? null : agent.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New key
                  </button>
                </div>
              </div>

              {selectedAgentId === agent.id && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3">
                  <input
                    value={credName}
                    onChange={(e) => setCredName(e.target.value)}
                    placeholder="Credential label"
                    className="rounded-md border bg-background px-3 py-1.5 text-xs flex-1 min-w-[200px]"
                  />
                  <button
                    type="button"
                    onClick={() => generateKey(agent.id)}
                    className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    Generate API Key
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Machine credentials</p>
                {agent.credentials.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No credentials generated yet.</p>
                ) : (
                  <div className="divide-y rounded-md border">
                    {agent.credentials.map((cred) => (
                      <div key={cred.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <Key className="h-3.5 w-3.5 text-muted-foreground" />
                          <span className="font-medium">{cred.name}</span>
                          <span className="font-mono text-muted-foreground">{cred.credential_prefix}…</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {cred.revoked_at ? (
                            <span className="text-rose-600">Revoked</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => revokeKey(cred.id)}
                              className="inline-flex items-center gap-1 text-rose-600 hover:underline"
                            >
                              <ShieldOff className="h-3 w-3" />
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
