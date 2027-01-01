import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  approveAndPublishCanonicalRecord,
  bulkPublishCanonicalRecordsToNV,
  bulkTransitionRecords,
  createCanonicalRecord,
  listCanonicalRecords,
  publishCanonicalRecordToNV,
  removeCanonicalImage,
  updateCanonicalRecord
} from "@/modules/canonical/canonical.service";
import {
  CanonicalContentType,
  isUnifiedWorkflowStatus,
  UnifiedWorkflowStatus,
  WorkflowStatus
} from "@/modules/canonical/workflow";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const url = new URL(request.url);
    const type = (url.searchParams.get("type") ?? "event") as CanonicalContentType;
    const status = (url.searchParams.get("status") || undefined) as WorkflowStatus | undefined;
    const rawWorkflowStatus = url.searchParams.get("workflow_status") || undefined;
    const workflow_status: UnifiedWorkflowStatus | undefined = isUnifiedWorkflowStatus(rawWorkflowStatus)
      ? rawWorkflowStatus
      : undefined;
    const pubParam = url.searchParams.get("is_published");
    const is_published = pubParam === "true" ? true : pubParam === "false" ? false : undefined;
    const category = url.searchParams.get("category") || undefined;
    const search = url.searchParams.get("search") || undefined;
    const page = Number(url.searchParams.get("page") || 1);
    const pageSize = Number(url.searchParams.get("page_size") || 50);

    const data = await listCanonicalRecords(type, {
      status,
      workflow_status,
      is_published,
      category,
      search,
      page,
      pageSize
    });
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const createSchema = z.object({
  type: z.enum(["event", "business", "offer"]),
  data: z.record(z.unknown())
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const { type, data } = createSchema.parse(await parseJsonBody(request));
    requirePermission(
      actor,
      type === "event" ? "events.create" : type === "business" ? "businesses.create" : "offers.create"
    );
    const created = await createCanonicalRecord(type, data, actor.name);
    return apiSuccess(created, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid(),
    patch: z.record(z.unknown())
  }),
  z.object({
    action: z.literal("bulk_transition"),
    type: z.enum(["event", "business", "offer"]),
    ids: z.array(z.string().uuid()).min(1),
    target_status: z.enum(["pending", "preparing", "approved", "rejected"]),
    review_notes: z.string().optional()
  }),
  z.object({
    action: z.literal("approve_publish"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid(),
    review_notes: z.string().optional()
  }),
  z.object({
    action: z.literal("publish_nv"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid()
  }),
  z.object({
    action: z.literal("bulk_publish_nv"),
    type: z.enum(["event", "business", "offer"]),
    ids: z.array(z.string().uuid()).min(1)
  }),
  z.object({
    action: z.literal("remove_image"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid()
  })
]);

export async function PATCH(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const body = patchSchema.parse(await parseJsonBody(request));

    if (body.action === "update") {
      requirePermission(
        actor,
        body.type === "event" ? "events.update" : body.type === "business" ? "businesses.update" : "offers.update"
      );
      const updated = await updateCanonicalRecord(body.type, body.id, body.patch, actor.name);
      return apiSuccess(updated, 200, requestId);
    }

    if (body.action === "bulk_transition") {
      requirePermission(
        actor,
        body.type === "event" ? "events.review" : body.type === "business" ? "businesses.review" : "offers.review"
      );
      const result = await bulkTransitionRecords(
        body.type,
        body.ids,
        body.target_status,
        body.review_notes,
        actor.name
      );
      if (body.target_status === "approved" && result.updated_ids.length > 0) {
        const pub = await bulkPublishCanonicalRecordsToNV(
          body.type,
          result.updated_ids,
          actor.name
        );
        return apiSuccess({ ...result, published_count: pub.published_count, publish_failed: pub.failed }, 200, requestId);
      }
      return apiSuccess(result, 200, requestId);
    }

    if (body.action === "approve_publish") {
      requirePermission(
        actor,
        body.type === "event" ? "events.review" : body.type === "business" ? "businesses.review" : "offers.review"
      );
      const published = await approveAndPublishCanonicalRecord(body.type, body.id, actor.name, body.review_notes);
      return apiSuccess(published, 200, requestId);
    }

    if (body.action === "remove_image") {
      requirePermission(
        actor,
        body.type === "event" ? "events.update" : body.type === "business" ? "businesses.update" : "offers.update"
      );
      const updated = await removeCanonicalImage(body.type, body.id, actor.name);
      return apiSuccess(updated, 200, requestId);
    }

    requirePermission(actor, "publications.retry");
    if (body.action === "bulk_publish_nv") {
      const result = await bulkPublishCanonicalRecordsToNV(body.type, body.ids, actor.name);
      return apiSuccess(result, 200, requestId);
    }
    const published = await publishCanonicalRecordToNV(body.type, body.id, actor.name);
    return apiSuccess(published, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
