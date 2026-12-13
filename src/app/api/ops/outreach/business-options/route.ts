import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { AppError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    requirePermission(await getActiveHumanOperator(request), "businesses.read");
    const { data, error } = await (await getSupabaseUserClient()).from("businesses").select("id,business_name").order("business_name").limit(500);
    if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
    return apiSuccess(data ?? [], 200, requestId);
  } catch (cause) { return apiError(cause, requestId); }
}
