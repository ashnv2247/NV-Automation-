import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { getContentItemById } from "@/modules/content/content.service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    await authenticateAgentFromRequest(request);
    const { id } = await context.params;
    const found = getContentItemById(id);
    return apiSuccess(
      {
        content_item_id: found.item.id,
        review_status: found.item.review_status,
        reviews: found.reviews
      },
      200,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
