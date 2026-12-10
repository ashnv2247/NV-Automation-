import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { startPublicationJob } from "@/modules/publishing/publishing.service";

const startSchema = z.object({ run_id: z.string().uuid().optional().nullable() }).optional();

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "publications.report");
    const { id } = await context.params;
    const raw = await parseJsonBody(request).catch(() => ({}));
    const body = startSchema.parse(raw);
    const attempt = startPublicationJob(id, actor, body?.run_id ?? null);
    return apiSuccess(attempt, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
