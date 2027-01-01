import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listNewsletters } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_newsletters.read");
    const url = new URL(request.url);
    const newsletters = await listNewsletters({
      runId: url.searchParams.get("run_id") ?? undefined,
      status: url.searchParams.get("status") ?? undefined
    });
    return apiSuccess({ newsletters }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
