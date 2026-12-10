import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { approveContentItem, rejectContentItem, requestChangesOnContentItem, startUnderReview } from "@/modules/approvals/approvals.service";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { listContentItems } from "@/modules/content/content.service";
import { ensurePublicationJobForApprovedItem } from "@/modules/publishing/publishing.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
    const url = new URL(request.url);
    const status = url.searchParams.get("status") ?? undefined;
    const all = listContentItems({ pageSize: 100 });
    const queue = status
      ? all.items.filter((i) => i.item.review_status === status)
      : all.items.filter((i) => ["submitted", "under_review", "changes_requested"].includes(i.item.review_status));
    return apiSuccess({ items: queue, total: queue.length }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const reviewActionSchema = z.object({
  content_item_id: z.string().uuid(),
  action: z.enum(["start_review", "approve", "reject", "request_changes"]),
  feedback: z.string().optional(),
  rejection_reason: z.string().optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const body = reviewActionSchema.parse(await parseJsonBody(request));

    let result;
    if (body.action === "start_review") {
      result = startUnderReview(body.content_item_id, actor);
    } else if (body.action === "approve") {
      result = await approveContentItem(body.content_item_id, actor, body.feedback, (item, rev) => {
        ensurePublicationJobForApprovedItem(item, rev, actor);
      });
    } else if (body.action === "reject") {
      result = await rejectContentItem(body.content_item_id, actor, body.rejection_reason ?? "");
    } else {
      result = await requestChangesOnContentItem(body.content_item_id, actor, body.feedback ?? "");
    }

    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
