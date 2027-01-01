import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { agentClaimCampaignRun } from "@/modules/division-b/division-b.service";

const schema = z.object({
  lease_seconds: z.number().int().min(60).max(3600).default(900)
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const agent = authenticateDivBAgent(request, ["B1", "B4"]);
    const body = schema.parse(await parseJsonBody(request));
    const run = await agentClaimCampaignRun(
      agent.job_code as "B1" | "B4",
      agent.execution_identity,
      body.lease_seconds
    );
    return apiSuccess({ run, no_work: run === null }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
