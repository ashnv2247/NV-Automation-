import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { createOrSyncReviewBatch, listReviewBatches } from "@/modules/human-review/review-batches.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "events.read");
    const data = await listReviewBatches();
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const a7BatchSchema = z.object({
  name: z.string().optional(),
  batch_type: z.enum(["daily_content", "magazine", "social_media"]).optional(),
  geographic_scope: z.string().optional(),
  mark_notification_sent: z.boolean().optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "events.read");
    const body = a7BatchSchema.parse(await parseJsonBody(request));
    const result = await createOrSyncReviewBatch({
      name: body.name,
      batch_type: body.batch_type,
      geographic_scope: body.geographic_scope,
      markNotificationSent: body.mark_notification_sent ?? true,
      actorLabel: actor.agent_code
    });
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://nv-automation.vercel.app";
    return apiSuccess(
      {
        ...result,
        full_review_url: `${baseUrl.replace(/\/$/, "")}${result.review_url}`
      },
      201,
      requestId
    );
  } catch (err) {
    return apiError(err, requestId);
  }
}
