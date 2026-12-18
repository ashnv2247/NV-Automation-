import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listAuditLogsFromDb } from "@/modules/audit/audit.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { ActorType } from "@/types/domain";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "audit.read");
    const url = new URL(request.url);
    const logs = await listAuditLogsFromDb({
      actorType: (url.searchParams.get("actor_type") as ActorType | null) ?? undefined,
      action: url.searchParams.get("action") ?? undefined,
      resourceType: url.searchParams.get("resource_type") ?? undefined,
      limit: Number(url.searchParams.get("limit") || 100)
    });
    return apiSuccess({ logs }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
