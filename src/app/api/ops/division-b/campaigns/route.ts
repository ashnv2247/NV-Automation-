import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { createCampaign, listCampaigns } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { createCampaignSchema } from "@/types/division-b";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_campaigns.read");
    const url = new URL(request.url);
    const campaigns = await listCampaigns({
      status: url.searchParams.get("status") ?? undefined,
      campaignType: url.searchParams.get("campaign_type") ?? undefined,
      search: url.searchParams.get("search") ?? undefined
    });
    return apiSuccess({ campaigns }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_campaigns.write");
    const body = createCampaignSchema.parse(await parseJsonBody(request));
    const campaign = await createCampaign({ ...body, created_by: actor.id });
    return apiSuccess(campaign, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
