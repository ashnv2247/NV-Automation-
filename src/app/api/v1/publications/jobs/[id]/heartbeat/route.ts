import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { heartbeatPublicationJob } from "@/modules/publishing/publishing.service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "publications.claim");
    const { id } = await context.params;
    const job = heartbeatPublicationJob(id, actor);
    return apiSuccess(job, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
