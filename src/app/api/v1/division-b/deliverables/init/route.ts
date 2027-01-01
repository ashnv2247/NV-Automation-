import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { agentInitDeliverablesForApprovedRuns } from "@/modules/division-b/division-b.service";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const agent = authenticateDivBAgent(request, ["B2", "B5"]);
    const result = await agentInitDeliverablesForApprovedRuns(agent.job_code as "B2" | "B5");
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
