import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    return apiSuccess(
      {
        agent_code: actor.agent_code,
        workflow_code: actor.workflow_code,
        permissions: actor.permissions
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
