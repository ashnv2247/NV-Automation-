"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Key, Plus, ShieldOff } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

interface AgentEntry {
  id: string;
  agent_code: string;
  name: string;
  description: string | null;
  provider: string;
  workflow_code: "W01" | "W04B";
  status: "active" | "disabled";
  last_activity_at: string | null;
  credentials: Array<{ id: string; credential_prefix: string; name: string; revoked_at: string | null; last_used_at: string | null }>;
}

export default function AgentsPage() {
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [credName, setCredName] = useState("Primary Runtime Key");
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<{ agents: AgentEntry[] }>({
    queryKey: ["ops-agents"],
    queryFn: async () => {
      const res = await fetch("/api/ops/agents");
      const json = await res.json();
      return json.data;
    }
  });

  async function generateKey(agentId: string) {
    setRevealedSecret(null);
    const res = await fetch("/api/ops/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_credential", agent_id: agentId, name: credName, expires_in_days: 90 })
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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Agents &amp; Credentials</h1>
        <p className="text-sm text-muted-foreground">
          Manage external Muse agent identities, scoped permissions, and machine API credentials.
        </p>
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
          {data?.agents.map((agent) => (
            <div key={agent.id} className="rounded-lg border bg-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Bot className="h-5 w-5 text-primary" />
                  <div>
                    <Link href={`/agents/${agent.id}`} className="text-base font-semibold hover:underline">
                      {agent.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {agent.agent_code} • Provider: {agent.provider} • Workflow: {agent.workflow_code}
                    </p>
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
                    <span>New Key</span>
                  </button>
                </div>
              </div>

              {selectedAgentId === agent.id && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3">
                  <input
                    value={credName}
                    onChange={(e) => setCredName(e.target.value)}
                    placeholder="Credential label"
                    className="rounded-md border bg-background px-3 py-1.5 text-xs flex-1 min-w-48"
                  />
                  <button
                    type="button"
                    onClick={() => generateKey(agent.id)}
                    className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
                  >
                    Generate Secret
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Credentials ({agent.credentials.length})</p>
                {agent.credentials.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Key className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-medium">{c.name}</span>
                      <code className="text-muted-foreground">{c.credential_prefix}••••••••</code>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.revoked_at ? (
                        <span className="text-rose-600">Revoked</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => revokeKey(c.id)}
                          className="inline-flex items-center gap-1 text-rose-600 hover:underline"
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
