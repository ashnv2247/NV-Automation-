import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { recordReviewDecisions } from "@/modules/human-review/review-decisions.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

const decisionSchema = z.object({
  batch_id: z.string().uuid(),
  items: z
    .array(
      z.object({
        content_type: z.enum(["event", "business", "offer", "magazine", "social_media"]),
        record_id: z.string().uuid()
      })
    )
    .min(1),
  decision: z.enum(["approved", "rejected", "revision_requested", "deferred"]),
  rejection_reason: z.string().optional(),
  review_notes: z.string().optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "events.review");
    const body = decisionSchema.parse(await parseJsonBody(request));
    const result = await recordReviewDecisions({
      batchId: body.batch_id,
      items: body.items,
      decision: body.decision,
      rejectionReason: body.rejection_reason,
      reviewNotes: body.review_notes,
      reviewerId: actor.id,
      reviewerName: actor.name
    });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
