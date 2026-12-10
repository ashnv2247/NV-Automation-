import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { processBatchSubmission } from "@/modules/content/batch.service";
import { checkIdempotency, saveIdempotency } from "@/modules/content/content.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "events.create");
    const body = await parseJsonBody(request);
    const idemKey = request.headers.get("idempotency-key");
    const idem = checkIdempotency(actor.id, idemKey, "POST /api/v1/submissions/batch", body);
    if (idem.hit) {
      return apiSuccess(idem.body, idem.status, requestId);
    }

    const result = await processBatchSubmission(body, actor);
    saveIdempotency(actor.id, idemKey, "POST /api/v1/submissions/batch", idem.requestHash, 200, result);
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
