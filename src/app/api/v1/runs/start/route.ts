import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { startAgentRun } from "@/modules/agents/agents.service";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";

const startRunSchema = z.object({
  task_reference: z.string().max(240).optional(),
  instructions_summary: z.string().max(2000).optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const body = startRunSchema.parse(await parseJsonBody(request).catch(() => ({})));
    const run = startAgentRun(actor, body);
    return apiSuccess(run, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
