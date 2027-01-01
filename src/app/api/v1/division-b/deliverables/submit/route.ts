import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { agentSubmitDeliverable } from "@/modules/division-b/division-b.service";
import { newsletterSubmissionSchema, postSubmissionSchema } from "@/types/division-b";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const agent = authenticateDivBAgent(request, ["B2", "B3", "B5"]);
    const raw = await parseJsonBody(request);

    if (agent.job_code === "B5") {
      const body = newsletterSubmissionSchema.parse(raw);
      const newsletter = await agentSubmitDeliverable({
        entityType: "newsletter",
        entityId: body.newsletter_id,
        claimToken: body.claim_token,
        jobCode: "B5",
        payload: body.payload,
        executionId: body.execution_id,
        idempotencyKey: body.idempotency_key
      });
      return apiSuccess({ entity_type: "newsletter", deliverable: newsletter }, 200, requestId);
    }

    const body = postSubmissionSchema.parse(raw);
    const post = await agentSubmitDeliverable({
      entityType: "post",
      entityId: body.post_id,
      claimToken: body.claim_token,
      jobCode: agent.job_code as "B2" | "B3",
      payload: body.payload,
      executionId: body.execution_id,
      idempotencyKey: body.idempotency_key
    });
    return apiSuccess({ entity_type: "post", deliverable: post }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
