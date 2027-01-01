import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { agentRecordNotificationOutcome } from "@/modules/division-b/division-b.service";
import { notificationStatusSchema } from "@/types/division-b";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const agent = authenticateDivBAgent(request, ["B1", "B2", "B3", "B4", "B5"]);
    const body = notificationStatusSchema.parse(await parseJsonBody(request));
    const result = await agentRecordNotificationOutcome({
      idempotencyKey: body.idempotency_key,
      campaignRunId: body.campaign_run_id,
      entityId: body.entity_id,
      jobCode: body.job_code ?? agent.job_code,
      status: body.status,
      providerMessageId: body.provider_message_id,
      threadId: body.thread_id,
      errorMessage: body.error_message,
      actorId: agent.execution_identity
    });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
