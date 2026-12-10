import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { createContentRevision } from "@/modules/content/content.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { ensurePublicationJobForApprovedItem } from "@/modules/publishing/publishing.service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "businesses.update");
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const updated = await createContentRevision(id, "business", body, actor, (item, rev) => {
      ensurePublicationJobForApprovedItem(item, rev, actor);
    });
    return apiSuccess(
      {
        id: updated.item.id,
        review_status: updated.item.review_status,
        revision_number: updated.current_revision?.revision_number
      },
      201,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
