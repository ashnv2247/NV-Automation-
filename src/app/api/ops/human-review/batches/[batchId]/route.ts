import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { getReviewBatchDetail } from "@/modules/human-review/review-batches.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ batchId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "events.read");
    const { batchId } = await context.params;
    const data = await getReviewBatchDetail(batchId);
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
