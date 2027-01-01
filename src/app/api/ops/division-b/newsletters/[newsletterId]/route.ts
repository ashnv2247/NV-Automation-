import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { getNewsletterDetail } from "@/modules/division-b/division-b.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ newsletterId: string }> }
) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social_newsletters.read");
    const { newsletterId } = await context.params;
    const data = await getNewsletterDetail(newsletterId);
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
