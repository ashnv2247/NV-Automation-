import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { AppError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    requirePermission(await getActiveHumanOperator(request), "segments.read");
    const { data, error } = await (await getSupabaseUserClient()).from("v_outreach_segment_summary").select("*").order("segment_name");
    if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
    return apiSuccess({ items: data ?? [] }, 200, requestId);
  } catch (cause) { return apiError(cause, requestId); }
}
