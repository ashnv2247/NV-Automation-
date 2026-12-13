import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "suppressions.write");
    const { id } = z.object({ id: z.string().uuid() }).parse(await parseJsonBody(request));
    const { data, error } = await (await getSupabaseUserClient())
      .from("outreach_suppressions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id)
      .is("revoked_at", null)
      .select("*")
      .maybeSingle();
    if (error) throw new ValidationError(error.message);
    if (!data) throw new NotFoundError("Active suppression not found.");
    return apiSuccess(data, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}
