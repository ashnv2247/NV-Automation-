import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { ValidationError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    requirePermission(await getActiveHumanOperator(request), "campaigns.mark_ready");
    const { id } = z.object({ id: z.string().uuid() }).parse(await parseJsonBody(request));
    const { data, error } = await (await getSupabaseUserClient()).rpc("outreach_mark_campaign_ready", { p_campaign_id: id });
    if (error) throw new ValidationError(error.message);
    return apiSuccess(data, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}
