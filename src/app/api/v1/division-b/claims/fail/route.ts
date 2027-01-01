import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { agentFailClaim } from "@/modules/division-b/division-b.service";

const schema = z.object({
  entity_type: z.enum(["campaign_run", "post", "newsletter"]),
  entity_id: z.string().uuid(),
  claim_token: z.string().uuid(),
  error_message: z.string().min(1).max(2000),
  retryable: z.boolean().default(true),
  execution_id: z.string().max(200).optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const agent = authenticateDivBAgent(request, ["B1", "B2", "B3", "B4", "B5"]);
    const body = schema.parse(await parseJsonBody(request));
    const result = await agentFailClaim({
      entityType: body.entity_type,
      entityId: body.entity_id,
      claimToken: body.claim_token,
      errorMessage: body.error_message,
      retryable: body.retryable,
      executionId: body.execution_id,
      jobCode: agent.job_code
    });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
