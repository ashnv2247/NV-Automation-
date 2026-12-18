import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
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

function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export async function writeAuditLog(input: RecordAuditInput): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const sb = getSupabaseAdmin();
  const metadata = {
    actor_label: input.actorLabel,
    ...(sanitizeAuditPayload(input.metadata) ?? {})
  };
  await sb.from("audit_logs").insert({
    actor_type: input.actorType,
    actor_id: input.actorId,
    action: input.action,
    resource_type: input.resourceType,
    resource_id: input.resourceId ?? null,
    workflow_id: input.workflowId ?? null,
    before_data: sanitizeAuditPayload(input.beforeData),
    after_data: sanitizeAuditPayload(input.afterData),
    metadata,
    request_id: input.requestId ?? null
  });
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
  if (isSupabaseConfigured()) {
    void writeAuditLog(input).catch(() => {});
  }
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

export async function listAuditLogsFromDb(filter: AuditFilter = {}): Promise<AuditLogRecord[]> {
  if (!isSupabaseConfigured()) {
    return listAuditLogs(filter);
  }
  const sb = getSupabaseAdmin();
  let query = sb
    .from("audit_logs")
    .select("id, actor_type, actor_id, action, resource_type, resource_id, workflow_id, before_data, after_data, metadata, request_id, created_at")
    .order("created_at", { ascending: false })
    .limit(Math.min(500, Math.max(1, filter.limit ?? 100)));

  if (filter.actorType) query = query.eq("actor_type", filter.actorType);
  if (filter.action) query = query.ilike("action", `%${filter.action}%`);
  if (filter.resourceType) query = query.eq("resource_type", filter.resourceType);
  if (filter.workflowId) query = query.eq("workflow_id", filter.workflowId);

  const { data, error } = await query;
  if (error) throw error;

  return (data ?? []).map((row) => {
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    return {
      id: row.id as string,
      actor_type: row.actor_type as ActorType,
      actor_id: (row.actor_id as string | null) ?? null,
      actor_label: String(meta.actor_label ?? row.actor_type ?? "system"),
      action: row.action as string,
      resource_type: row.resource_type as string,
      resource_id: (row.resource_id as string | null) ?? null,
      workflow_id: (row.workflow_id as string | null) ?? null,
      before_data: (row.before_data as Record<string, unknown> | null) ?? null,
      after_data: (row.after_data as Record<string, unknown> | null) ?? null,
      metadata: meta,
      request_id: (row.request_id as string | null) ?? null,
      created_at: row.created_at as string
    };
  });
}
