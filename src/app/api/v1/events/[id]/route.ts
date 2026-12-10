import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { getContentItemById } from "@/modules/content/content.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { NotFoundError } from "@/lib/errors";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "events.read");
    const { id } = await context.params;
    const found = getContentItemById(id);
    if (found.item.content_type !== "event") throw new NotFoundError("Event not found.");
    return apiSuccess(found, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
