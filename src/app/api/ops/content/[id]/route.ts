import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { getContentItemById } from "@/modules/content/content.service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const { id } = await context.params;
    const item = getContentItemById(id);
    return apiSuccess(item, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
