import { ActorType } from "@/types/domain";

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

/** Audit table removed in standalone-table simplification (0011); kept as no-op for caller compatibility. */
export async function writeAuditLog(_input: RecordAuditInput): Promise<void> {
  return;
}

export const recordAuditLog = writeAuditLog;

export async function listAuditLogs(_filters: Record<string, unknown> = {}) {
  return [];
}
