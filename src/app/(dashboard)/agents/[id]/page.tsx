"use client";

import Link from "next/link";
import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

export default function AgentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, isLoading } = useQuery({
    queryKey: ["ops-agents"],
    queryFn: async () => {
      const res = await fetch("/api/ops/agents");
      const json = await res.json();
      return json.data as {
        agents: Array<{
          id: string;
          agent_code: string;
          name: string;
          description: string | null;
          workflow_code: string;
          status: string;
          permissions: string[];
          last_activity_at: string | null;
        }>;
      };
    }
  });

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading agent...</div>;
  const agent = data?.agents.find((a) => a.id === id);
  if (!agent) return <div className="p-6 text-sm text-rose-600">Agent not found.</div>;

  return (
    <div className="space-y-6">
      <Link href="/agents" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Agents</span>
      </Link>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{agent.name}</h1>
          <p className="text-xs text-muted-foreground">
            {agent.agent_code} • Workflow {agent.workflow_code}
          </p>
        </div>
        <StatusBadge status={agent.status} />
      </div>

      <div className="rounded-lg border bg-card p-4 space-y-2">
        <h2 className="text-sm font-semibold">Assigned Permissions</h2>
        <div className="flex flex-wrap gap-1.5">
          {agent.permissions.map((p) => (
            <span key={p} className="rounded-md bg-muted px-2 py-1 text-xs font-mono">
              {p}
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-lg border bg-card p-4 space-y-2">
        <h2 className="text-sm font-semibold">Quick Integration Guide</h2>
        <pre className="rounded-md bg-muted p-3 text-xs overflow-x-auto">
{`curl -H "Authorization: Bearer <agent_api_key>" \\
  http://localhost:3000/api/v1/agents/me/instructions`}
        </pre>
      </div>
    </div>
  );
}
