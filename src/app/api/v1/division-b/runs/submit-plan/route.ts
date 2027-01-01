import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { ForbiddenError } from "@/lib/errors";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { agentSubmitCampaignPlan } from "@/modules/division-b/division-b.service";
import { planSubmissionSchema } from "@/types/division-b";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const agent = authenticateDivBAgent(request, ["B1", "B4"]);
    const body = planSubmissionSchema.parse(await parseJsonBody(request));
    if (body.job_code !== agent.job_code) {
      throw new ForbiddenError(`Token scoped to ${agent.job_code} cannot submit as ${body.job_code}.`);
    }
    const run = await agentSubmitCampaignPlan({
      runId: body.run_id,
      claimToken: body.claim_token,
      jobCode: agent.job_code as "B1" | "B4",
      plan: body.plan,
      shortagesFound: body.shortages_found,
      executionId: body.execution_id,
      idempotencyKey: body.idempotency_key
    });
    return apiSuccess({ run }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
