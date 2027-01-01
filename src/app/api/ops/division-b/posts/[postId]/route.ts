import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { getPostDetail } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ postId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_content.read");
    const { postId } = await context.params;
    const data = await getPostDetail(postId);
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
