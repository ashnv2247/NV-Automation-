import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import {
  checkIdempotency,
  createBusinessItem,
  listContentItems,
  saveIdempotency
} from "@/modules/content/content.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { ensurePublicationJobForApprovedItem } from "@/modules/publishing/publishing.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "businesses.read");
    const url = new URL(request.url);
    const result = listContentItems({
      contentType: "business",
      reviewStatus: url.searchParams.get("review_status") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      page: Number(url.searchParams.get("page") || 1),
      pageSize: Number(url.searchParams.get("page_size") || 25)
    });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "businesses.create");
    const body = await parseJsonBody(request);
    const idemKey = request.headers.get("idempotency-key");
    const idem = checkIdempotency(actor.id, idemKey, "POST /api/v1/businesses", body);
    if (idem.hit) {
      return apiSuccess(idem.body, idem.status, requestId);
    }

    const created = await createBusinessItem(body, actor, (item, rev) => {
      ensurePublicationJobForApprovedItem(item, rev, actor);
    });
    const payload = {
      id: created.item.id,
      review_status: created.item.review_status,
      revision_number: created.current_revision?.revision_number ?? 1,
      duplicate_warnings: created.current_revision?.duplicate_warnings ?? []
    };
    saveIdempotency(actor.id, idemKey, "POST /api/v1/businesses", idem.requestHash, 201, payload);
    return apiSuccess(payload, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
