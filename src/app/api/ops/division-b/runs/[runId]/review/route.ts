import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { reviewCampaignPlanAsHuman } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { reviewDecisionSchema } from "@/types/division-b";

export async function POST(
  request: Request,
  context: { params: Promise<{ runId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_content.review");
    const { runId } = await context.params;
    const body = reviewDecisionSchema.parse(await parseJsonBody(request));
    const updated = await reviewCampaignPlanAsHuman({
      runId,
      expectedPlanVersion: body.expected_version,
      decision: body.decision,
      feedback: body.feedback,
      idempotencyKey: body.idempotency_key
    });
    return apiSuccess(updated, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
