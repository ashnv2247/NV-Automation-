import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  listSocialMediaPosts,
  updateSocialMediaPost
} from "@/modules/human-review/social-media.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "events.read");

    const url = new URL(request.url);
    const status = url.searchParams.get("status") || undefined;
    const platform = url.searchParams.get("platform") || undefined;
    const batchId = url.searchParams.get("batch_id") || undefined;
    const search = url.searchParams.get("search") || undefined;

    const data = await listSocialMediaPosts({ status, platform, batchId, search });
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const patchSchema = z.object({
  id: z.string().uuid(),
  caption: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  status: z
    .enum(["Pending Review", "Approved", "Needs Revision", "Rejected", "Published"])
    .optional(),
  review_feedback: z.string().nullable().optional()
});

export async function PATCH(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "events.review");

    const body = patchSchema.parse(await parseJsonBody(request));
    const updated = await updateSocialMediaPost({
      id: body.id,
      caption: body.caption,
      hashtags: body.hashtags,
      status: body.status,
      review_feedback: body.review_feedback,
      reviewerId: actor.id
    });

    return apiSuccess(updated, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
