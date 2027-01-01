import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  duplicateCampaign,
  getCampaignDetail,
  updateCampaign
} from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { updateCampaignSchema } from "@/types/division-b";

export async function GET(
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_campaigns.read");
    const { campaignId } = await context.params;
    const data = await getCampaignDetail(campaignId);
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_campaigns.write");
    const { campaignId } = await context.params;
    const raw = await parseJsonBody(request);
    const body = updateCampaignSchema.parse(raw);
    const updated = await updateCampaign(campaignId, body, actor.id);
    return apiSuccess(updated, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const actionSchema = z.object({ action: z.literal("duplicate") });

export async function POST(
  request: Request,
  context: { params: Promise<{ campaignId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_campaigns.write");
    const { campaignId } = await context.params;
    actionSchema.parse(await parseJsonBody(request));
    const copy = await duplicateCampaign(campaignId, actor.id);
    return apiSuccess(copy, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
