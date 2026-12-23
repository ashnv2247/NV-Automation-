import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  approveAndPublishMagazine,
  bulkApproveAndPublishMagazines,
  bulkRejectMagazines,
  createMagazine,
  listMagazines,
  MagazineWorkflowStatus,
  rejectMagazine,
  reopenMagazine,
  updateMagazine
} from "@/modules/magazines/magazines.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "events.read");

    const url = new URL(request.url);
    const status = (url.searchParams.get("status") || undefined) as MagazineWorkflowStatus | undefined;
    const pubParam = url.searchParams.get("is_published");
    const is_published = pubParam === "true" ? true : pubParam === "false" ? false : undefined;
    const search = url.searchParams.get("search") || undefined;
    const page = Number(url.searchParams.get("page") || 1);
    const pageSize = Number(url.searchParams.get("page_size") || 25);

    const data = await listMagazines({ status, is_published, search, page, pageSize });
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "events.create");
    const body = z.record(z.unknown()).parse(await parseJsonBody(request));
    const created = await createMagazine(body, actor.name);
    return apiSuccess(created, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"),
    id: z.string().uuid(),
    patch: z.record(z.unknown())
  }),
  z.object({
    action: z.literal("approve_publish"),
    id: z.string().uuid(),
    review_notes: z.string().optional()
  }),
  z.object({
    action: z.literal("reject"),
    id: z.string().uuid(),
    review_notes: z.string().optional()
  }),
  z.object({
    action: z.literal("reopen"),
    id: z.string().uuid()
  }),
  z.object({
    action: z.literal("bulk_approve_publish"),
    ids: z.array(z.string().uuid()).min(1)
  }),
  z.object({
    action: z.literal("bulk_reject"),
    ids: z.array(z.string().uuid()).min(1),
    review_notes: z.string().optional()
  })
]);

export async function PATCH(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const body = patchSchema.parse(await parseJsonBody(request));

    if (body.action === "update") {
      requirePermission(actor, "events.update");
      const updated = await updateMagazine(body.id, body.patch, actor.name);
      return apiSuccess(updated, 200, requestId);
    }

    requirePermission(actor, "events.review");

    if (body.action === "approve_publish") {
      const published = await approveAndPublishMagazine(body.id, actor.name, body.review_notes);
      return apiSuccess(published, 200, requestId);
    }
    if (body.action === "reject") {
      const rejected = await rejectMagazine(body.id, actor.name, body.review_notes);
      return apiSuccess(rejected, 200, requestId);
    }
    if (body.action === "reopen") {
      const reopened = await reopenMagazine(body.id, actor.name);
      return apiSuccess(reopened, 200, requestId);
    }
    if (body.action === "bulk_approve_publish") {
      const result = await bulkApproveAndPublishMagazines(body.ids, actor.name);
      return apiSuccess(result, 200, requestId);
    }

    const result = await bulkRejectMagazines(body.ids, actor.name, body.review_notes);
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

