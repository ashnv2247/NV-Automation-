import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/modules/audit/audit.service";
import { Stage2ContentType } from "@/modules/media/cloudinary.service";
import { PreparationStatus, QaDecisionRecord, QaStatus, WorkflowStatus } from "./workflow";

function tableName(type: Stage2ContentType): "events" | "businesses" | "offers" {
  if (type === "event") return "events";
  if (type === "business") return "businesses";
  return "offers";
}

export function extractQaDecision(
  draft: Record<string, unknown> | null | undefined,
  currentVersion: number
): QaDecisionRecord {
  const raw = draft?._qa as Partial<QaDecisionRecord> | undefined;
  if (!raw || typeof raw !== "object") {
    return {
      status: "pending_qa",
      version: currentVersion,
      reviewed_at: null,
      reviewed_by: null,
      notes: null
    };
  }
  const stale = raw.status === "approved" && raw.version !== currentVersion;
  return {
    status: stale ? "pending_qa" : (raw.status ?? "pending_qa"),
    version: raw.version ?? currentVersion,
    reviewed_at: raw.reviewed_at ?? null,
    reviewed_by: raw.reviewed_by ?? null,
    notes: raw.notes ?? null,
    invalidated_at: stale ? new Date().toISOString() : raw.invalidated_at ?? null,
    invalidated_reason: stale ? "Content version changed after QA approval" : raw.invalidated_reason ?? null
  };
}

export function invalidateQaInDraft(
  draft: Record<string, unknown> | null | undefined,
  reason: string
): Record<string, unknown> | null {
  if (!draft || !draft._qa) return draft ?? null;
  const qa = draft._qa as Partial<QaDecisionRecord>;
  if (qa.status !== "approved") return draft;
  return {
    ...draft,
    _qa: {
      ...qa,
      status: "pending_qa",
      invalidated_at: new Date().toISOString(),
      invalidated_reason: reason
    }
  };
}

export interface QaQueueItem {
  id: string;
  content_type: Stage2ContentType;
  title: string;
  status: WorkflowStatus;
  preparation_status: PreparationStatus;
  preparation_version: number;
  qa: QaDecisionRecord;
  description: string | null;
  suburb: string | null;
  image_url: string | null;
  permanent_image_url: string | null;
  source_url: string | null;
  updated_at: string;
}

export async function listQaQueue(filter: {
  type?: Stage2ContentType | "all";
  qa_status?: QaStatus | "all";
} = {}): Promise<QaQueueItem[]> {
  const sb = getSupabaseAdmin();
  const types: Stage2ContentType[] =
    !filter.type || filter.type === "all" ? ["event", "business", "offer"] : [filter.type];

  const items: QaQueueItem[] = [];
  for (const t of types) {
    const { data, error } = await sb
      .from(tableName(t))
      .select("*")
      .in("status", ["accepted", "preparing", "ready_to_publish"])
      .order("updated_at", { ascending: false })
      .limit(100);
    if (error) throw new AppError("DB_READ_ERROR", error.message, 500);

    for (const row of data ?? []) {
      const r = row as Record<string, unknown>;
      const version = Number(r.preparation_version ?? 0);
      const draft = (r.preparation_draft as Record<string, unknown> | null) ?? null;
      const qa = extractQaDecision(draft, version);
      if (filter.qa_status && filter.qa_status !== "all" && qa.status !== filter.qa_status) {
        continue;
      }
      const effTitle =
        t === "business"
          ? String((draft?.business_name ?? r.business_name ?? "Untitled Business") as string)
          : String((draft?.title ?? r.title ?? "Untitled") as string);
      items.push({
        id: String(r.id),
        content_type: t,
        title: effTitle,
        status: r.status as WorkflowStatus,
        preparation_status: r.preparation_status as PreparationStatus,
        preparation_version: version,
        qa,
        description: (draft?.description ?? r.description ?? null) as string | null,
        suburb: (draft?.suburb ?? r.suburb ?? null) as string | null,
        image_url: (r.image_url ?? null) as string | null,
        permanent_image_url: (r.permanent_image_url ?? null) as string | null,
        source_url: (draft?.source_url ?? r.source_url ?? null) as string | null,
        updated_at: String(r.updated_at)
      });
    }
  }

  return items.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
}

export async function recordQaDecision(
  type: Stage2ContentType,
  id: string,
  action: "approve" | "reject" | "request_changes",
  notes: string | undefined,
  actor: { id: string | null; type: "human" | "agent"; label: string }
) {
  if ((action === "reject" || action === "request_changes") && (!notes || !notes.trim())) {
    throw new ValidationError("Review notes are required when rejecting or requesting changes.");
  }

  const sb = getSupabaseAdmin();
  const table = tableName(type);
  const { data: existing, error: readErr } = await sb.from(table).select("*").eq("id", id).maybeSingle();
  if (readErr) throw new AppError("DB_READ_ERROR", readErr.message, 500);
  if (!existing) throw new NotFoundError(`${type} ${id} not found.`);

  const row = existing as Record<string, unknown>;
  const currentStatus = row.status as WorkflowStatus;
  if (!["accepted", "preparing", "ready_to_publish"].includes(currentStatus)) {
    throw new ConflictError(
      `Record must be approved for Stage 2 before QA review (current status: ${currentStatus}).`,
      "INVALID_QA_STATE"
    );
  }

  const version = Number(row.preparation_version ?? 0);
  const nowIso = new Date().toISOString();
  const existingDraft = ((row.preparation_draft as Record<string, unknown> | null) ?? {});
  const prevQa = extractQaDecision(existingDraft, version);

  const nextQaStatus: QaStatus =
    action === "approve" ? "approved" : action === "reject" ? "rejected" : "needs_revision";

  const nextQa: QaDecisionRecord = {
    status: nextQaStatus,
    version,
    reviewed_at: nowIso,
    reviewed_by: actor.label,
    notes: notes?.trim() || null
  };

  const updatePatch: Record<string, unknown> = {
    preparation_draft: { ...existingDraft, _qa: nextQa },
    updated_by: actor.label
  };

  let nextWorkflowStatus: WorkflowStatus = currentStatus;
  let nextPrepStatus = row.preparation_status as PreparationStatus;
  if (action === "reject" || action === "request_changes") {
    nextPrepStatus = "needs_revision";
    if (currentStatus === "ready_to_publish") {
      nextWorkflowStatus = "preparing";
    }
    updatePatch.preparation_status = nextPrepStatus;
    updatePatch.status = nextWorkflowStatus;
  }

  const { data: updated, error: updErr } = await sb
    .from(table)
    .update(updatePatch)
    .eq("id", id)
    .select("*")
    .single();
  if (updErr) throw new AppError("DB_UPDATE_ERROR", updErr.message, 500);

  const auditAction =
    action === "approve"
      ? "qa.approved"
      : action === "reject"
      ? "qa.rejected"
      : "qa.revision_requested";

  await writeAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.label,
    action: auditAction,
    resourceType: type,
    resourceId: id,
    beforeData: {
      status: currentStatus,
      preparation_status: row.preparation_status,
      qa_status: prevQa.status
    },
    afterData: {
      status: nextWorkflowStatus,
      preparation_status: nextPrepStatus,
      qa_status: nextQaStatus
    },
    metadata: {
      entity_type: type,
      record_id: id,
      preparation_version: version,
      qa_status: nextQaStatus,
      review_notes: notes?.trim() || null,
      outcome: "success"
    }
  });

  return {
    record: updated,
    qa: nextQa
  };
}
