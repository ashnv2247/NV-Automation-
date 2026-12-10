import { randomUUID } from "node:crypto";
import { getOpsStore } from "@/lib/database/store";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { generateAgentSecret } from "@/lib/security/crypto";
import { recordAuditLog } from "@/modules/audit/audit.service";
import {
  AgentCredentialRecord,
  AgentRecord,
  AgentRunRecord,
  AuthenticatedActor,
  PermissionKey
} from "@/types/domain";

export function listAgents(): AgentRecord[] {
  return getOpsStore().state.agents;
}

export function getAgentById(id: string): AgentRecord {
  const agent = getOpsStore().state.agents.find((a) => a.id === id);
  if (!agent) throw new NotFoundError(`Agent ${id} not found.`);
  return agent;
}

export function registerAgent(
  input: {
    agent_code: string;
    name: string;
    description?: string;
    provider?: string;
    workflow_code: "W01" | "W04B";
    permissions: PermissionKey[];
  },
  actor: AuthenticatedActor
): AgentRecord {
  const store = getOpsStore();
  if (store.state.agents.some((a) => a.agent_code === input.agent_code)) {
    throw new ConflictError(`Agent code ${input.agent_code} already exists.`);
  }

  const workflow = store.state.workflows.find((w) => w.workflow_code === input.workflow_code);
  if (!workflow) throw new ValidationError(`Unknown workflow code: ${input.workflow_code}`);

  const now = new Date().toISOString();
  const agent: AgentRecord = {
    id: randomUUID(),
    agent_code: input.agent_code,
    name: input.name,
    description: input.description ?? null,
    provider: input.provider ?? "Muse",
    workflow_id: workflow.id,
    workflow_code: workflow.workflow_code,
    status: "active",
    permissions: input.permissions,
    last_seen_at: null,
    last_activity_at: null,
    created_at: now,
    updated_at: now
  };

  store.state.agents.push(agent);

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "agent.created",
    resourceType: "agent",
    resourceId: agent.id,
    workflowId: workflow.id,
    afterData: { agent_code: agent.agent_code, name: agent.name, workflow_code: agent.workflow_code }
  });

  return agent;
}

export function setAgentStatus(agentId: string, status: "active" | "disabled", actor: AuthenticatedActor): AgentRecord {
  const agent = getAgentById(agentId);
  const before = { status: agent.status };
  agent.status = status;
  agent.updated_at = new Date().toISOString();

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: status === "disabled" ? "agent.disabled" : "agent.enabled",
    resourceType: "agent",
    resourceId: agent.id,
    workflowId: agent.workflow_id,
    beforeData: before,
    afterData: { status }
  });

  return agent;
}

export function updateAgentPermissions(
  agentId: string,
  permissions: PermissionKey[],
  actor: AuthenticatedActor
): AgentRecord {
  const agent = getAgentById(agentId);
  const before = { permissions: agent.permissions };
  agent.permissions = [...new Set(permissions)];
  agent.updated_at = new Date().toISOString();

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "agent.permissions_updated",
    resourceType: "agent",
    resourceId: agent.id,
    workflowId: agent.workflow_id,
    beforeData: before,
    afterData: { permissions: agent.permissions }
  });

  return agent;
}

/**
 * Generates a new scoped API credential. Returns the plaintext secret ONCE.
 */
export function createAgentCredential(
  input: { agent_id: string; name: string; expires_in_days?: number | null },
  actor: AuthenticatedActor
): { credential: Omit<AgentCredentialRecord, "secret_hash">; plain_secret: string } {
  const agent = getAgentById(input.agent_id);
  const { plainSecret, prefix, secretHash } = generateAgentSecret();
  const now = new Date();
  const expiresAt =
    input.expires_in_days && input.expires_in_days > 0
      ? new Date(now.getTime() + input.expires_in_days * 86_400_000).toISOString()
      : null;

  const record: AgentCredentialRecord = {
    id: randomUUID(),
    agent_id: agent.id,
    credential_prefix: prefix,
    secret_hash: secretHash,
    name: input.name,
    expires_at: expiresAt,
    revoked_at: null,
    last_used_at: null,
    created_by: actor.type === "human" ? actor.id : null,
    created_at: now.toISOString()
  };

  getOpsStore().state.agentCredentials.push(record);

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "credential.created",
    resourceType: "agent_credential",
    resourceId: record.id,
    workflowId: agent.workflow_id,
    afterData: { agent_id: agent.id, credential_prefix: prefix, name: record.name, expires_at: expiresAt }
  });

  const { secret_hash: _omitted, ...safeCredential } = record;
  void _omitted;
  return { credential: safeCredential, plain_secret: plainSecret };
}

export function listAgentCredentials(agentId: string): Array<Omit<AgentCredentialRecord, "secret_hash">> {
  return getOpsStore()
    .state.agentCredentials.filter((c) => c.agent_id === agentId)
    .map(({ secret_hash: _omitted, ...rest }) => {
      void _omitted;
      return rest;
    });
}

export function revokeAgentCredential(credentialId: string, actor: AuthenticatedActor): void {
  const store = getOpsStore();
  const cred = store.state.agentCredentials.find((c) => c.id === credentialId);
  if (!cred) throw new NotFoundError("Credential not found.");
  if (cred.revoked_at) return;

  cred.revoked_at = new Date().toISOString();
  const agent = store.state.agents.find((a) => a.id === cred.agent_id);

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "credential.revoked",
    resourceType: "agent_credential",
    resourceId: cred.id,
    workflowId: agent?.workflow_id ?? null,
    afterData: { credential_prefix: cred.credential_prefix, revoked_at: cred.revoked_at }
  });
}

export function getAgentInstructions(agent: Extract<AuthenticatedActor, { type: "agent" }>) {
  if (agent.workflow_code === "W01") {
    return {
      agent_code: agent.agent_code,
      assigned_workflow: "W01",
      role: "Content Research Agent for Neighbourhood Voice",
      supported_content_types: ["event", "business", "offer"],
      responsibilities: [
        "Check existing records for duplicates via POST /api/v1/duplicates/check before creating records.",
        "Collect accurate information from official and verifiable external sources.",
        "Preserve source references on every submission.",
        "Associate offers with an existing business identity.",
        "Submit completed records or drafts via /api/v1/events, /api/v1/businesses, /api/v1/offers, or /api/v1/submissions/batch.",
        "Never invent missing dates, prices, addresses, promotional terms, or source references."
      ],
      restrictions: [
        "Cannot approve your own research.",
        "Cannot publish directly to the Neighbourhood Voice website.",
        "Cannot modify permissions or workflow configuration."
      ],
      api_documentation: "/api/v1/openapi.json"
    };
  }

  return {
    agent_code: agent.agent_code,
    assigned_workflow: "W04B",
    role: "Website Publishing Agent for Neighbourhood Voice",
    supported_content_types: ["event", "business", "offer"],
    responsibilities: [
      "Retrieve eligible publication jobs via GET /api/v1/publications/jobs.",
      "Atomically claim one job via POST /api/v1/publications/jobs/:id/claim before publishing.",
      "Read the exact approved revision and verify business dependencies.",
      "Publish to Neighbourhood Voice using the authorized integration procedure.",
      "Report completion (external_record_id, published_url, published_at) or failure via /complete or /fail."
    ],
    restrictions: [
      "Never publish unapproved or expired content.",
      "Never silently alter approved factual information.",
      "Never create duplicate business profiles to publish an offer."
    ],
    api_documentation: "/api/v1/openapi.json"
  };
}

// Lightweight Agent Run Tracking (Accountability, not orchestration)
export function startAgentRun(
  agent: Extract<AuthenticatedActor, { type: "agent" }>,
  input: { task_reference?: string; instructions_summary?: string }
): AgentRunRecord {
  const now = new Date().toISOString();
  const run: AgentRunRecord = {
    id: randomUUID(),
    agent_id: agent.id,
    workflow_id: agent.workflow_id,
    task_reference: input.task_reference ?? null,
    instructions_summary: input.instructions_summary ?? null,
    status: "started",
    records_created: 0,
    records_updated: 0,
    publication_results: [],
    error_message: null,
    started_at: now,
    completed_at: null,
    created_at: now,
    updated_at: now
  };
  getOpsStore().state.runs.unshift(run);
  return run;
}

export function updateAgentRun(
  runId: string,
  agentId: string,
  patch: {
    status: AgentRunRecord["status"];
    records_created?: number;
    records_updated?: number;
    publication_results?: unknown[];
    error_message?: string | null;
  }
): AgentRunRecord {
  const run = getOpsStore().state.runs.find((r) => r.id === runId && r.agent_id === agentId);
  if (!run) throw new NotFoundError("Agent run not found.");

  run.status = patch.status;
  if (patch.records_created !== undefined) run.records_created = patch.records_created;
  if (patch.records_updated !== undefined) run.records_updated = patch.records_updated;
  if (patch.publication_results !== undefined) run.publication_results = patch.publication_results;
  if (patch.error_message !== undefined) run.error_message = patch.error_message;
  run.updated_at = new Date().toISOString();
  if (patch.status === "completed" || patch.status === "failed" || patch.status === "cancelled") {
    run.completed_at = run.updated_at;
  }
  return run;
}
