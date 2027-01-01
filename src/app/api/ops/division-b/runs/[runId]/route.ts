import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  cancelCampaignRunAsHuman,
  getCampaignRunDetail,
  retryFailedRunAsHuman
} from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ runId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_campaigns.read");
    const { runId } = await context.params;
    const data = await getCampaignRunDetail(runId);
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const runActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), reason: z.string().max(1000).optional() }),
  z.object({ action: z.literal("retry") })
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ runId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_content.review");
    const { runId } = await context.params;
    const body = runActionSchema.parse(await parseJsonBody(request));
    if (body.action === "cancel") {
      const cancelled = await cancelCampaignRunAsHuman({
        runId,
        reason: body.reason,
        idempotencyKey: `cancel:${runId}:${requestId}`
      });
      return apiSuccess(cancelled, 200, requestId);
    }
    const retried = await retryFailedRunAsHuman(runId, actor.id);
    return apiSuccess(retried, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
