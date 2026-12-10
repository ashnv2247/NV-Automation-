"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { StatusBadge } from "@/components/ui/status-badge";

interface WorkflowConfigResponse {
  workflows: Array<{ id: string; workflow_code: "W01" | "W04B"; name: string; description: string | null; enabled: boolean }>;
  approval_policies: Array<{
    id: string;
    content_type: "event" | "business" | "offer";
    approval_required: boolean;
    separate_publication_approval: boolean;
    required_reviewer_role: string;
  }>;
}

export default function WorkflowSettingsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<WorkflowConfigResponse>({
    queryKey: ["ops-workflows"],
    queryFn: async () => {
      const res = await fetch("/api/ops/workflows");
      const json = await res.json();
      return json.data;
    }
  });

  async function togglePolicy(
    contentType: "event" | "business" | "offer",
    field: "approval_required" | "separate_publication_approval",
    value: boolean
  ) {
    await fetch("/api/ops/workflows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_policy", content_type: contentType, [field]: value })
    });
    await queryClient.invalidateQueries({ queryKey: ["ops-workflows"] });
  }

  async function toggleWorkflow(workflowCode: "W01" | "W04B", enabled: boolean) {
    await fetch("/api/ops/workflows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_workflow", workflow_code: workflowCode, enabled })
    });
    await queryClient.invalidateQueries({ queryKey: ["ops-workflows"] });
  }

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading workflow settings...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Workflow Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure W01 and W04B workflows and per-content-type human approval policies.
        </p>
      </div>

      <section className="rounded-lg border bg-card p-5 space-y-4">
        <h2 className="text-sm font-semibold">Active Phase 1 Workflows</h2>
        <div className="divide-y">
          {data?.workflows.map((wf) => (
            <div key={wf.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">
                  {wf.workflow_code} — {wf.name}
                </p>
                <p className="text-xs text-muted-foreground">{wf.description}</p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={wf.enabled ? "active" : "disabled"} />
                <button
                  type="button"
                  onClick={() => toggleWorkflow(wf.workflow_code, !wf.enabled)}
                  className="rounded-md border px-3 py-1.5 text-xs hover:bg-muted"
                >
                  {wf.enabled ? "Disable" : "Enable"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border bg-card p-5 space-y-4">
        <h2 className="text-sm font-semibold">Approval Policies</h2>
        <div className="divide-y">
          {data?.approval_policies.map((p) => (
            <div key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-sm font-medium capitalize">{p.content_type}</p>
                <p className="text-xs text-muted-foreground">Required reviewer role: {p.required_reviewer_role}</p>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={p.approval_required}
                    onChange={(e) => togglePolicy(p.content_type, "approval_required", e.target.checked)}
                  />
                  <span>Content approval required</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={p.separate_publication_approval}
                    onChange={(e) => togglePolicy(p.content_type, "separate_publication_approval", e.target.checked)}
                  />
                  <span>Separate publication approval</span>
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
