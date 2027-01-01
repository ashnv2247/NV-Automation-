import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { startCampaignRun } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { startCampaignRunSchema } from "@/types/division-b";

export async function POST(
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_campaigns.run");
    const { campaignId } = await context.params;
    const body = startCampaignRunSchema.parse(await parseJsonBody(request));
    const run = await startCampaignRun({
      campaignId,
      coverage_start: body.coverage_start,
      coverage_end: body.coverage_end,
      actorId: actor.id
    });
    return apiSuccess(run, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
