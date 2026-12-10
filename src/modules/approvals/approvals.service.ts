import { randomUUID } from "node:crypto";
import { getOpsStore } from "@/lib/database/store";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { recordAuditLog } from "@/modules/audit/audit.service";
import { enrichContentItem } from "@/modules/content/content.service";
import { createNotification } from "@/modules/notifications/notifications.service";
import { requireHumanActor, requirePermission } from "@/modules/permissions/permissions.service";
import { assertValidReviewTransition, getWorkflowByCode } from "@/modules/workflows/workflows.service";
import { AuthenticatedActor, ContentItemRecord, ContentReviewRecord, ContentRevisionRecord } from "@/types/domain";

function getReviewPermission(contentType: ContentItemRecord["content_type"]) {
  if (contentType === "event") return "events.review" as const;
  if (contentType === "business") return "businesses.review" as const;
  return "offers.review" as const;
}

export function startUnderReview(contentItemId: string, actor: AuthenticatedActor) {
  const human = requireHumanActor(actor);
  const store = getOpsStore();
  const item = store.state.contentItems.find((i) => i.id === contentItemId);
  if (!item) throw new NotFoundError("Content item not found.");

  requirePermission(human, getReviewPermission(item.content_type));
  assertValidReviewTransition(item.review_status, "under_review");

  const before = { review_status: item.review_status };
  item.review_status = "under_review";
  item.updated_at = new Date().toISOString();

  if (item.current_revision_id) {
    store.state.reviews.push({
      id: randomUUID(),
      content_item_id: item.id,
      content_revision_id: item.current_revision_id,
      decision: "under_review",
      reviewer_user_id: human.id,
      reviewer_name: human.name,
      is_policy_auto_approved: false,
      feedback: null,
      rejection_reason: null,
      created_at: item.updated_at
    });
  }

  recordAuditLog({
    actorType: "human",
    actorId: human.id,
    actorLabel: human.name,
    action: "content.under_review",
    resourceType: item.content_type,
    resourceId: item.id,
    workflowId: getWorkflowByCode("W01").id,
    beforeData: before,
    afterData: { review_status: "under_review" }
  });

  return enrichContentItem(item);
}

export async function approveContentItem(
  contentItemId: string,
  actor: AuthenticatedActor,
  feedback?: string,
  onApproved?: (item: ContentItemRecord, revision: ContentRevisionRecord) => void
) {
  const human = requireHumanActor(actor);
  const store = getOpsStore();
  const item = store.state.contentItems.find((i) => i.id === contentItemId);
  if (!item) throw new NotFoundError("Content item not found.");

  requirePermission(human, getReviewPermission(item.content_type));
  assertValidReviewTransition(item.review_status, "approved");

  const rev = store.state.revisions.find((r) => r.id === item.current_revision_id);
  if (!rev) throw new ConflictError("No revision available to approve.");

  const before = { review_status: item.review_status, approved_revision_id: item.approved_revision_id };
  const now = new Date().toISOString();

  item.review_status = "approved";
  item.approved_revision_id = rev.id;
  item.updated_at = now;

  // Mark agent-reported sources as human_verified upon approval
  for (const s of rev.sources) {
    if (s.verification_status === "agent_reported") {
      s.verification_status = "human_verified";
    }
  }

  const review: ContentReviewRecord = {
    id: randomUUID(),
    content_item_id: item.id,
    content_revision_id: rev.id,
    decision: "approved",
    reviewer_user_id: human.id,
    reviewer_name: human.name,
    is_policy_auto_approved: false,
    feedback: feedback ?? null,
    rejection_reason: null,
    created_at: now
  };
  store.state.reviews.push(review);

  recordAuditLog({
    actorType: "human",
    actorId: human.id,
    actorLabel: human.name,
    action: "content.approved",
    resourceType: item.content_type,
    resourceId: item.id,
    workflowId: getWorkflowByCode("W01").id,
    beforeData: before,
    afterData: { review_status: "approved", approved_revision_id: rev.id, revision_number: rev.revision_number }
  });

  await createNotification({
    notificationType: "submission_approved",
    title: `${item.content_type} approved`,
    message: `${human.name} approved revision #${rev.revision_number}.`,
    resourceType: item.content_type,
    resourceId: item.id,
    actionUrl: `/${item.content_type === "business" ? "businesses" : `${item.content_type}s`}/${item.id}`
  });

  if (onApproved) onApproved(item, rev);

  return enrichContentItem(item);
}

export async function rejectContentItem(
  contentItemId: string,
  actor: AuthenticatedActor,
  rejectionReason: string
) {
  const human = requireHumanActor(actor);
  if (!rejectionReason || rejectionReason.trim().length < 3) {
    throw new ValidationError("A rejection reason is required.");
  }

  const store = getOpsStore();
  const item = store.state.contentItems.find((i) => i.id === contentItemId);
  if (!item) throw new NotFoundError("Content item not found.");

  requirePermission(human, getReviewPermission(item.content_type));
  assertValidReviewTransition(item.review_status, "rejected");

  const rev = store.state.revisions.find((r) => r.id === item.current_revision_id);
  if (!rev) throw new ConflictError("No revision available to reject.");

  const before = { review_status: item.review_status };
  const now = new Date().toISOString();
  item.review_status = "rejected";
  item.updated_at = now;

  store.state.reviews.push({
    id: randomUUID(),
    content_item_id: item.id,
    content_revision_id: rev.id,
    decision: "rejected",
    reviewer_user_id: human.id,
    reviewer_name: human.name,
    is_policy_auto_approved: false,
    feedback: null,
    rejection_reason: rejectionReason.trim(),
    created_at: now
  });

  recordAuditLog({
    actorType: "human",
    actorId: human.id,
    actorLabel: human.name,
    action: "content.rejected",
    resourceType: item.content_type,
    resourceId: item.id,
    workflowId: getWorkflowByCode("W01").id,
    beforeData: before,
    afterData: { review_status: "rejected", rejection_reason: rejectionReason.trim() }
  });

  await createNotification({
    notificationType: "submission_rejected",
    title: `${item.content_type} rejected`,
    message: `${human.name} rejected the submission: ${rejectionReason.trim()}`,
    resourceType: item.content_type,
    resourceId: item.id
  });

  return enrichContentItem(item);
}

export async function requestChangesOnContentItem(
  contentItemId: string,
  actor: AuthenticatedActor,
  feedback: string
) {
  const human = requireHumanActor(actor);
  if (!feedback || feedback.trim().length < 3) {
    throw new ValidationError("Feedback is required when requesting changes.");
  }

  const store = getOpsStore();
  const item = store.state.contentItems.find((i) => i.id === contentItemId);
  if (!item) throw new NotFoundError("Content item not found.");

  requirePermission(human, getReviewPermission(item.content_type));
  assertValidReviewTransition(item.review_status, "changes_requested");

  const rev = store.state.revisions.find((r) => r.id === item.current_revision_id);
  if (!rev) throw new ConflictError("No revision available.");

  const before = { review_status: item.review_status };
  const now = new Date().toISOString();
  item.review_status = "changes_requested";
  item.updated_at = now;

  store.state.reviews.push({
    id: randomUUID(),
    content_item_id: item.id,
    content_revision_id: rev.id,
    decision: "changes_requested",
    reviewer_user_id: human.id,
    reviewer_name: human.name,
    is_policy_auto_approved: false,
    feedback: feedback.trim(),
    rejection_reason: null,
    created_at: now
  });

  recordAuditLog({
    actorType: "human",
    actorId: human.id,
    actorLabel: human.name,
    action: "content.changes_requested",
    resourceType: item.content_type,
    resourceId: item.id,
    workflowId: getWorkflowByCode("W01").id,
    beforeData: before,
    afterData: { review_status: "changes_requested", feedback: feedback.trim() }
  });

  await createNotification({
    notificationType: "changes_requested",
    title: `Changes requested on ${item.content_type}`,
    message: `${human.name} requested changes: ${feedback.trim()}`,
    resourceType: item.content_type,
    resourceId: item.id
  });

  return enrichContentItem(item);
}
