import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { publishBatchSelection } from "@/modules/human-review/review-decisions.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

const publishSchema = z.object({
  batch_id: z.string().uuid(),
  items: z
    .array(
      z.object({
        content_type: z.enum(["event", "business", "offer", "magazine"]),
        record_id: z.string().uuid()
      })
    )
    .min(1)
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "publications.retry");
    const body = publishSchema.parse(await parseJsonBody(request));
    const result = await publishBatchSelection({
      batchId: body.batch_id,
      items: body.items,
      actorLabel: actor.name
    });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
