import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { getMediaAssetWithSignedUrl } from "@/modules/media/media.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "media.read");
    const { id } = await context.params;
    const asset = getMediaAssetWithSignedUrl(id);
    return apiSuccess(asset, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
