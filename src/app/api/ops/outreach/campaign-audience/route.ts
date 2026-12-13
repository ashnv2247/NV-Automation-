import { z } from "zod";
import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { AppError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    requirePermission(await getActiveHumanOperator(request), "campaigns.read");
    const campaignId = z.string().uuid().parse(new URL(request.url).searchParams.get("id"));
    const { data, error } = await (await getSupabaseUserClient()).rpc("outreach_campaign_audience", { p_campaign_id: campaignId });
    if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
    const recipients = data ?? [];
    const counts: Record<string, number> = { eligible: 0 };
    for (const row of recipients) {
      const key = row.exclusion_reason || "eligible";
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return apiSuccess({ counts, total: recipients.length, recipients }, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}
