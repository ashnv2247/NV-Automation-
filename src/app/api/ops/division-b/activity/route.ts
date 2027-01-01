import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listActivityLogs } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_activity.read");
    const url = new URL(request.url);
    const logs = await listActivityLogs({
      employeeId: url.searchParams.get("employee_id") ?? undefined,
      campaignRunId: url.searchParams.get("campaign_run_id") ?? undefined,
      jobCode: url.searchParams.get("job_code") ?? undefined,
      action: url.searchParams.get("action") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      limit: Number(url.searchParams.get("limit") ?? 100)
    });
    return apiSuccess({ logs }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
