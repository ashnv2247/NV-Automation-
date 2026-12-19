export type CanonicalContentType = "event" | "business" | "offer";
export type Stage2ContentType = "event" | "business" | "offer";

export type WorkflowStatus =
  | "pending_screening"
  | "rejected"
  | "accepted"
  | "preparing"
  | "ready_to_publish";

export type WorkflowStage = "all" | "screening" | "preparation" | "publishing";

export type PreparationStatus = "pending" | "in_progress" | "needs_revision" | "ready";

export type PublishingChannel = "website" | "facebook" | "instagram" | "email";

export type ChannelStatus =
  | "not_selected"
  | "pending"
  | "ready"
  | "published"
  | "failed"
  | "archived";

export type QaStatus = "pending_qa" | "approved" | "rejected" | "needs_revision";

export const QA_STATUS_LABELS: Record<QaStatus, string> = {
  pending_qa: "Pending QA",
  approved: "QA Approved",
  rejected: "QA Rejected",
  needs_revision: "Needs Revision"
};

export interface QaDecisionRecord {
  status: QaStatus;
  version: number;
  reviewed_at: string | null;
  reviewed_by: string | null;
  notes: string | null;
  invalidated_at?: string | null;
  invalidated_reason?: string | null;
}

export const PREPARATION_STATUS_LABELS: Record<PreparationStatus, string> = {
  pending: "Pending",
  in_progress: "In Progress",
  needs_revision: "Needs Revision",
  ready: "Ready"
};

export const CHANNEL_STATUS_LABELS: Record<ChannelStatus, string> = {
  not_selected: "Not Selected",
  pending: "Pending",
  ready: "Ready",
  published: "Published",
  failed: "Failed",
  archived: "Archived"
};

export const WORKFLOW_STATUS_LABELS: Record<WorkflowStatus, string> = {
  pending_screening: "Pending Screening",
  rejected: "Rejected",
  accepted: "Accepted",
  preparing: "Preparing",
  ready_to_publish: "Ready to Publish"
};

export const STAGE_STATUSES: Record<Exclude<WorkflowStage, "all">, WorkflowStatus[]> = {
  screening: ["pending_screening", "rejected", "accepted"],
  preparation: ["accepted", "preparing", "ready_to_publish"],
  publishing: ["ready_to_publish"]
};

export const VALID_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  pending_screening: ["accepted", "rejected"],
  rejected: ["pending_screening"],
  accepted: ["preparing", "rejected", "pending_screening"],
  preparing: ["ready_to_publish", "accepted", "rejected"],
  ready_to_publish: ["preparing", "rejected"]
};

export function isValidTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  if (from === to) return false;
  return (VALID_TRANSITIONS[from] ?? []).includes(to);
}

export function getStageForStatus(status: WorkflowStatus): Exclude<WorkflowStage, "all"> {
  if (status === "preparing") return "preparation";
  if (status === "ready_to_publish") return "publishing";
  return "screening";
}
