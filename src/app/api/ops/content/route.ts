import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  createBusinessItem,
  createEventItem,
  createOfferItem,
  listContentItems
} from "@/modules/content/content.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { ensurePublicationJobForApprovedItem } from "@/modules/publishing/publishing.service";
import { ContentType } from "@/types/domain";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const url = new URL(request.url);
    const contentType = (url.searchParams.get("content_type") as ContentType | null) ?? undefined;
    const reviewStatus = url.searchParams.get("review_status") ?? undefined;
    const search = url.searchParams.get("search") ?? undefined;
    const page = Number(url.searchParams.get("page") || 1);
    const pageSize = Number(url.searchParams.get("page_size") || 25);

    const result = listContentItems({ contentType, reviewStatus, search, page, pageSize });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const createContentSchema = z.object({
  content_type: z.enum(["event", "business", "offer"]),
  payload: z.record(z.unknown())
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const { content_type, payload } = createContentSchema.parse(await parseJsonBody(request));

    const onAutoApproved = (
      item: Parameters<typeof ensurePublicationJobForApprovedItem>[0],
      rev: Parameters<typeof ensurePublicationJobForApprovedItem>[1]
    ) => {
      ensurePublicationJobForApprovedItem(item, rev, actor);
    };

    if (content_type === "event") {
      requirePermission(actor, "events.create");
      const created = await createEventItem(payload, actor, onAutoApproved);
      return apiSuccess(created, 201, requestId);
    }
    if (content_type === "business") {
      requirePermission(actor, "businesses.create");
      const created = await createBusinessItem(payload, actor, onAutoApproved);
      return apiSuccess(created, 201, requestId);
    }

    requirePermission(actor, "offers.create");
    const created = await createOfferItem(payload, actor, onAutoApproved);
    return apiSuccess(created, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
