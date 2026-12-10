import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { updateAgentRun } from "@/modules/agents/agents.service";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";

const completeRunSchema = z.object({
  records_created: z.number().int().nonnegative().optional(),
  records_updated: z.number().int().nonnegative().optional(),
  publication_results: z.array(z.unknown()).optional()
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const { id } = await context.params;
    const body = completeRunSchema.parse(await parseJsonBody(request).catch(() => ({})));
    const run = updateAgentRun(id, actor.id, { status: "completed", ...body });
    return apiSuccess(run, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
