import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { listPublicationJobs } from "@/modules/publishing/publishing.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "publications.read");
    const jobs = listPublicationJobs({ eligibleOnly: true });
    return apiSuccess({ jobs, count: jobs.length }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
