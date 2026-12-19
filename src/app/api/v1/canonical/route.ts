import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import {
  bulkTransitionRecords,
  createCanonicalRecord,
  listCanonicalRecords,
  recordExternalPublicationOutcome,
  updateCanonicalRecord
} from "@/modules/canonical/canonical.service";
import { CanonicalContentType, WorkflowStage, WorkflowStatus } from "@/modules/canonical/workflow";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const url = new URL(request.url);
    const type = (url.searchParams.get("type") ?? "event") as CanonicalContentType;
    requirePermission(
      actor,
      type === "event" ? "events.read" : type === "business" ? "businesses.read" : "offers.read"
    );

    const stage = (url.searchParams.get("stage") ?? "all") as WorkflowStage;
    const status = (url.searchParams.get("status") || undefined) as WorkflowStatus | undefined;
    const pubParam = url.searchParams.get("is_published");
    const is_published = pubParam === "true" ? true : pubParam === "false" ? false : undefined;
    const category = url.searchParams.get("category") || undefined;
    const search = url.searchParams.get("search") || undefined;
    const page = Number(url.searchParams.get("page") || 1);
    const pageSize = Number(url.searchParams.get("page_size") || 50);

    const data = await listCanonicalRecords(type, {
      stage,
      status,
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
    const actor = await authenticateAgentFromRequest(request);
    const { type, data } = createSchema.parse(await parseJsonBody(request));
    requirePermission(
      actor,
      type === "event" ? "events.create" : type === "business" ? "businesses.create" : "offers.create"
    );
    const created = await createCanonicalRecord(type, data, actor.agent_code);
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
    target_status: z.enum(["pending_screening", "rejected", "accepted", "preparing", "ready_to_publish"]),
    review_notes: z.string().optional()
  }),
  z.object({
    action: z.literal("report_publication"),
    type: z.enum(["event", "business", "offer"]),
    id: z.string().uuid(),
    success: z.boolean(),
    published_url: z.string().optional().nullable(),
    external_record_id: z.string().optional().nullable(),
    published_at: z.string().optional().nullable(),
    error_message: z.string().optional().nullable()
  })
]);

export async function PATCH(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const body = patchSchema.parse(await parseJsonBody(request));

    if (body.action === "update") {
      requirePermission(
        actor,
        body.type === "event" ? "events.update" : body.type === "business" ? "businesses.update" : "offers.update"
      );
      const updated = await updateCanonicalRecord(body.type, body.id, body.patch, actor.agent_code);
      return apiSuccess(updated, 200, requestId);
    }

    if (body.action === "bulk_transition") {
      requirePermission(
        actor,
        body.type === "event" ? "events.update" : body.type === "business" ? "businesses.update" : "offers.update"
      );
      const result = await bulkTransitionRecords(
        body.type,
        body.ids,
        body.target_status,
        body.review_notes,
        actor.agent_code
      );
      return apiSuccess(result, 200, requestId);
    }

    requirePermission(actor, "publications.report");
    const updated = await recordExternalPublicationOutcome(
      body.type,
      body.id,
      body,
      actor.agent_code
    );
    return apiSuccess(updated, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
