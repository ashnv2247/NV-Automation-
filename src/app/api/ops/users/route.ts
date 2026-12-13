import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    requirePermission(await getActiveHumanOperator(request), "settings.manage");
    const { data, error } = await getSupabaseAdmin().from("profiles")
      .select("id,full_name,email,status,roles(name)")
      .order("full_name");
    if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
    const profiles = (data ?? []).map(profile => ({
      id: profile.id, full_name: profile.full_name, email: profile.email,
      role_name: (profile.roles as unknown as { name: string } | null)?.name ?? "unknown", status: profile.status
    }));
    return apiSuccess({ profiles }, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}
