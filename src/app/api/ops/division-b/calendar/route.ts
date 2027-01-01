import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listCalendarEntries } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_content.read");
    const url = new URL(request.url);
    const data = await listCalendarEntries({
      status: url.searchParams.get("status") ?? undefined,
      platform: url.searchParams.get("platform") ?? undefined
    });
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
