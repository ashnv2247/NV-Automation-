import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { completePublicationJob } from "@/modules/publishing/publishing.service";

const completeSchema = z.object({
  external_record_id: z.string().min(1).max(240),
  published_url: z.string().url().optional().nullable(),
  published_at: z.string().datetime({ offset: true }).optional().nullable(),
  execution_notes: z.string().max(2000).optional().nullable(),
  result_metadata: z.record(z.unknown()).optional()
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "publications.report");
    const { id } = await context.params;
    const body = completeSchema.parse(await parseJsonBody(request));
    const result = await completePublicationJob(id, actor, body);
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
