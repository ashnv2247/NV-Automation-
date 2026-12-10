import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { NotFoundError } from "@/lib/errors";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { getContentItemById } from "@/modules/content/content.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "businesses.read");
    const { id } = await context.params;
    const found = getContentItemById(id);
    if (found.item.content_type !== "business") throw new NotFoundError("Business not found.");
    return apiSuccess(found, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
