import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { createOrSyncReviewBatch, listReviewBatches } from "@/modules/human-review/review-batches.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "events.read");

    const url = new URL(request.url);
    const status = url.searchParams.get("status") || undefined;
    const batchType = url.searchParams.get("batch_type") || undefined;
    const search = url.searchParams.get("search") || undefined;
    const sort = (url.searchParams.get("sort") || undefined) as "newest" | "oldest" | "awaiting" | "updated" | undefined;

    const data = await listReviewBatches({ status, batchType, search, sort });
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const createBatchSchema = z.object({
  name: z.string().optional(),
  batch_type: z.enum(["daily_content", "magazine", "social_media"]).optional(),
  geographic_scope: z.string().optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "events.review");
    const body = createBatchSchema.parse(await parseJsonBody(request));
    const created = await createOrSyncReviewBatch({
      ...body,
      actorLabel: actor.name
    });
    return apiSuccess(created, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
