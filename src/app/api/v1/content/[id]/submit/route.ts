import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { submitExistingContentItem } from "@/modules/content/content.service";
import { ensurePublicationJobForApprovedItem } from "@/modules/publishing/publishing.service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const { id } = await context.params;
    const updated = await submitExistingContentItem(id, actor, (item, rev) => {
      ensurePublicationJobForApprovedItem(item, rev, actor);
    });
    return apiSuccess({ id: updated.item.id, review_status: updated.item.review_status }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
