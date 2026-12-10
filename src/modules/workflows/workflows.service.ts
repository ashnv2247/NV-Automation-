import { getOpsStore } from "@/lib/database/store";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { recordAuditLog } from "@/modules/audit/audit.service";
import {
  AuthenticatedActor,
  ContentType,
  ReviewStatus,
  RoleName,
  WorkflowApprovalPolicyRecord,
  WorkflowRecord
} from "@/types/domain";

const VALID_REVIEW_TRANSITIONS: Record<ReviewStatus, ReviewStatus[]> = {
  draft: ["submitted", "archived"],
  submitted: ["under_review", "approved", "rejected", "changes_requested", "archived"],
  under_review: ["approved", "rejected", "changes_requested"],
  changes_requested: ["submitted", "archived"],
  approved: ["submitted", "archived"], // Creating a new reviewable revision transitions back via revision/submit
  rejected: ["submitted", "archived"],
  archived: []
};

export function assertValidReviewTransition(from: ReviewStatus, to: ReviewStatus): void {
  const allowed = VALID_REVIEW_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new ConflictError(`Invalid review status transition from "${from}" to "${to}".`, "INVALID_STATE_TRANSITION");
  }
}

export function listWorkflows(): WorkflowRecord[] {
  return getOpsStore().state.workflows;
}

export function getWorkflowByCode(code: "W01" | "W04B"): WorkflowRecord {
  const wf = getOpsStore().state.workflows.find((w) => w.workflow_code === code);
  if (!wf) throw new NotFoundError(`Workflow ${code} not found.`);
  return wf;
}

export function listApprovalPolicies(): WorkflowApprovalPolicyRecord[] {
  return getOpsStore().state.approvalPolicies;
}

export function getApprovalPolicy(contentType: ContentType): WorkflowApprovalPolicyRecord {
  const policy = getOpsStore().state.approvalPolicies.find((p) => p.content_type === contentType);
  if (!policy) {
    throw new NotFoundError(`Approval policy for ${contentType} not found.`);
  }
  return policy;
}

export function updateWorkflowSettings(
  workflowCode: "W01" | "W04B",
  patch: { enabled?: boolean; configuration?: Record<string, unknown> },
  actor: AuthenticatedActor
): WorkflowRecord {
  const wf = getWorkflowByCode(workflowCode);
  const before = { enabled: wf.enabled, configuration: wf.configuration };

  if (patch.enabled !== undefined) wf.enabled = patch.enabled;
  if (patch.configuration) wf.configuration = { ...wf.configuration, ...patch.configuration };
  wf.updated_at = new Date().toISOString();

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "workflow.configuration_updated",
    resourceType: "workflow",
    resourceId: wf.id,
    workflowId: wf.id,
    beforeData: before,
    afterData: { enabled: wf.enabled, configuration: wf.configuration }
  });

  return wf;
}

export function updateApprovalPolicy(
  contentType: ContentType,
  patch: {
    approval_required?: boolean;
    separate_publication_approval?: boolean;
    required_reviewer_role?: RoleName;
  },
  actor: AuthenticatedActor
): WorkflowApprovalPolicyRecord {
  const policy = getApprovalPolicy(contentType);
  const before = {
    approval_required: policy.approval_required,
    separate_publication_approval: policy.separate_publication_approval,
    required_reviewer_role: policy.required_reviewer_role
  };

  if (patch.approval_required !== undefined) policy.approval_required = patch.approval_required;
  if (patch.separate_publication_approval !== undefined) {
    policy.separate_publication_approval = patch.separate_publication_approval;
  }
  if (patch.required_reviewer_role !== undefined) policy.required_reviewer_role = patch.required_reviewer_role;
  policy.updated_by = actor.type === "human" ? actor.id : null;
  policy.updated_at = new Date().toISOString();

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "workflow.approval_policy_updated",
    resourceType: "workflow_approval_policy",
    resourceId: policy.id,
    workflowId: policy.workflow_id,
    beforeData: before,
    afterData: {
      content_type: contentType,
      approval_required: policy.approval_required,
      separate_publication_approval: policy.separate_publication_approval,
      required_reviewer_role: policy.required_reviewer_role
    }
  });

  return policy;
}
