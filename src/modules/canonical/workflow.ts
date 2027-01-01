export type CanonicalContentType = "event" | "business" | "offer";

export type WorkflowStatus = "pending" | "preparing" | "approved" | "rejected";

export const WORKFLOW_STATUS_LABELS: Record<WorkflowStatus, string> = {
  pending: "Pending",
  preparing: "Preparing",
  approved: "Approved",
  rejected: "Rejected"
};

export const VALID_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  pending: ["preparing", "approved", "rejected"],
  preparing: ["approved", "rejected", "pending"],
  approved: ["preparing", "rejected"],
  rejected: ["pending"]
};

export function isValidTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  if (from === to) return false;
  return (VALID_TRANSITIONS[from] ?? []).includes(to);
}

// Re-export unified A-Series workflow contract for shared imports
export * from "./workflow-contract";
