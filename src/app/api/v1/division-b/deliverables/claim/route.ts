import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { agentClaimDeliverable } from "@/modules/division-b/division-b.service";

const schema = z.object({
  lease_seconds: z.number().int().min(60).max(3600).default(900)
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const agent = authenticateDivBAgent(request, ["B2", "B3", "B5"]);
    const body = schema.parse(await parseJsonBody(request));
    const entityType = agent.job_code === "B5" ? "newsletter" : "post";
    const deliverable = await agentClaimDeliverable(
      entityType,
      agent.job_code as "B2" | "B3" | "B5",
      agent.execution_identity,
      body.lease_seconds
    );
    return apiSuccess({ entity_type: entityType, deliverable, no_work: deliverable === null }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
