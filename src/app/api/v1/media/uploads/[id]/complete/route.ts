import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { completeMediaUpload } from "@/modules/media/media.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

const completeSchema = z.object({
  width: z.number().int().positive().optional().nullable(),
  height: z.number().int().positive().optional().nullable(),
  content_revision_id: z.string().uuid().optional().nullable()
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "media.upload");
    const { id } = await context.params;
    const body = completeSchema.parse(await parseJsonBody(request));
    const asset = completeMediaUpload(id, body, actor);
    return apiSuccess(asset, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
