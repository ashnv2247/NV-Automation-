import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { ForbiddenError } from "@/lib/errors";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { getEnrichedPublicationJob } from "@/modules/publishing/publishing.service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "publications.read");
    const { id } = await context.params;
    const enriched = getEnrichedPublicationJob(id);
    if (enriched.job.approval_status !== "approved" && enriched.job.approval_status !== "not_required") {
      throw new ForbiddenError("Publishing agents cannot access unapproved publication jobs.");
    }
    return apiSuccess(enriched, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
