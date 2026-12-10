import { randomUUID } from "node:crypto";
import { getOpsStore } from "@/lib/database/store";
import { ActorType, AuditLogRecord } from "@/types/domain";

export interface RecordAuditInput {
  actorType: ActorType;
  actorId: string | null;
  actorLabel: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  workflowId?: string | null;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
  requestId?: string | null;
}

const SENSITIVE_KEYS = new Set(["secret", "plainSecret", "secret_hash", "password", "token", "authorization"]);

function sanitizeAuditPayload(obj: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!obj) return null;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      clean[key] = "[REDACTED]";
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export function recordAuditLog(input: RecordAuditInput): AuditLogRecord {
  const store = getOpsStore();
  const entry: AuditLogRecord = {
    id: randomUUID(),
    actor_type: input.actorType,
    actor_id: input.actorId,
    actor_label: input.actorLabel,
    action: input.action,
    resource_type: input.resourceType,
    resource_id: input.resourceId ?? null,
    workflow_id: input.workflowId ?? null,
    before_data: sanitizeAuditPayload(input.beforeData),
    after_data: sanitizeAuditPayload(input.afterData),
    metadata: sanitizeAuditPayload(input.metadata) ?? {},
    request_id: input.requestId ?? null,
    created_at: new Date().toISOString()
  };

  store.state.auditLogs.unshift(entry);
  return entry;
}

export interface AuditFilter {
  actorType?: ActorType;
  action?: string;
  resourceType?: string;
  workflowId?: string;
  limit?: number;
}

export function listAuditLogs(filter: AuditFilter = {}): AuditLogRecord[] {
  const store = getOpsStore();
  let logs = store.state.auditLogs;
  if (filter.actorType) logs = logs.filter((l) => l.actor_type === filter.actorType);
  if (filter.action) logs = logs.filter((l) => l.action.includes(filter.action!));
  if (filter.resourceType) logs = logs.filter((l) => l.resource_type === filter.resourceType);
  if (filter.workflowId) logs = logs.filter((l) => l.workflow_id === filter.workflowId);
  return logs.slice(0, filter.limit ?? 100);
}
