import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { updateAgentRun } from "@/modules/agents/agents.service";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";

const failRunSchema = z.object({
  error_message: z.string().min(1).max(2000)
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const { id } = await context.params;
    const body = failRunSchema.parse(await parseJsonBody(request));
    const run = updateAgentRun(id, actor.id, { status: "failed", error_message: body.error_message });
    return apiSuccess(run, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
