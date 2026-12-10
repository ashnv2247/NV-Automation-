import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { getAgentInstructions } from "@/modules/agents/agents.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    return apiSuccess(getAgentInstructions(actor), 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
