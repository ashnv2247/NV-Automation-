import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { getAgentById } from "@/modules/agents/agents.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const agent = getAgentById(actor.id);
    return apiSuccess(
      {
        id: agent.id,
        agent_code: agent.agent_code,
        name: agent.name,
        description: agent.description,
        provider: agent.provider,
        workflow_code: agent.workflow_code,
        status: agent.status,
        last_seen_at: agent.last_seen_at,
        last_activity_at: agent.last_activity_at
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
