import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getOpsStore } from "@/lib/database/store";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const store = getOpsStore();
    const runs = store.state.runs.filter((r) => r.agent_id === actor.id).slice(0, 20);
    const recentLogs = store.state.auditLogs.filter((l) => l.actor_id === actor.id).slice(0, 30);
    return apiSuccess({ runs, recent_audit_events: recentLogs }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
