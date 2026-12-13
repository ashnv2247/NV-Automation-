import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

const transitions: Record<string,string[]> = {
  draft: ["cancelled","archived"], ready: ["draft","in_progress","cancelled"],
  in_progress: ["paused","completed","cancelled"], paused: ["in_progress","completed","cancelled"],
  completed: ["archived"], cancelled: ["archived"], archived: []
};
export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const { id, status } = z.object({ id: z.string().uuid(), status: z.enum(["draft","in_progress","paused","completed","cancelled","archived"]) }).parse(await parseJsonBody(request));
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "campaigns.change_execution_state");
    const db = await getSupabaseUserClient();
    const { data: current, error: readError } = await db.from("outreach_campaigns").select("email_campaign_status").eq("id", id).maybeSingle();
    if (readError) throw new ValidationError(readError.message);
    if (!current) throw new NotFoundError();
    if (!transitions[current.email_campaign_status]?.includes(status)) throw new ValidationError("Invalid campaign status transition.");
    const { data, error } = await db.from("outreach_campaigns").update({ email_campaign_status: status, updated_by: actor.id }).eq("id", id).eq("email_campaign_status", current.email_campaign_status).select("*").maybeSingle();
    if (error) throw new ValidationError(error.message);
    if (!data) throw new ValidationError("Campaign changed. Refresh and retry.");
    return apiSuccess(data, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}
