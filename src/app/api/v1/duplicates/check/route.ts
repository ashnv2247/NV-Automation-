import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { findDuplicateCandidates } from "@/modules/content/duplicates.service";
import { duplicateCheckSchema } from "@/modules/content/schemas";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    await authenticateAgentFromRequest(request);
    const body = duplicateCheckSchema.parse(await parseJsonBody(request));
    const candidates = findDuplicateCandidates(body);
    return apiSuccess({ candidates, has_duplicates: candidates.length > 0 }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
