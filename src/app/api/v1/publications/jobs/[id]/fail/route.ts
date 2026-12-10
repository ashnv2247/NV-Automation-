import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { failPublicationJob } from "@/modules/publishing/publishing.service";

const failSchema = z.object({
  error_code: z.string().min(1).max(120),
  error_message: z.string().min(1).max(2000),
  retryable: z.boolean().optional().default(false),
  ambiguous: z.boolean().optional().default(false),
  execution_notes: z.string().max(2000).optional().nullable()
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "publications.report");
    const { id } = await context.params;
    const body = failSchema.parse(await parseJsonBody(request));
    const result = await failPublicationJob(id, actor, body);
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
