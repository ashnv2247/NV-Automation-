import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import {
  listSocialMediaPosts,
  updateSocialMediaPost
} from "@/modules/human-review/social-media.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import type { SocialMediaWorkflowStage } from "@/types/social-media";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "social.read");

    const url = new URL(request.url);
    const stage = (url.searchParams.get("stage") || undefined) as SocialMediaWorkflowStage | "all" | undefined;
    const status = url.searchParams.get("status") || undefined;
    const platform = url.searchParams.get("platform") || undefined;
    const contentType = url.searchParams.get("content_type") || undefined;
    const assignedAgent = url.searchParams.get("assigned_agent") || undefined;
    const batchId = url.searchParams.get("batch_id") || undefined;
    const humanReviewOnly = url.searchParams.get("human_review_only") === "true";
    const search = url.searchParams.get("search") || undefined;

    const data = await listSocialMediaPosts({
      stage,
      status,
      platform,
      contentType,
      assignedAgent,
      batchId,
      humanReviewOnly,
      search
    });
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const patchSchema = z.object({
  id: z.string().uuid(),
  title: z.string().optional(),
  caption: z.string().optional(),
  hashtags: z.array(z.string()).optional(),
  content_date: z.string().nullable().optional(),
  assigned_agent: z
    .enum(["B1", "B2", "B3", "B4", "B5", "B6", "B7", "B8", "B9", "B10", "B11"])
    .nullable()
    .optional(),
  status: z
    .enum(["Pending Review", "Approved", "Needs Revision", "Rejected", "Published"])
    .optional(),
  review_feedback: z.string().nullable().optional(),
  published_url: z.string().nullable().optional(),
  action: z.enum(["edit", "approve", "request_revision", "reject", "confirm_published"]).optional()
});

export async function PATCH(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    const body = patchSchema.parse(await parseJsonBody(request));

    if (body.action === "confirm_published" || body.status === "Published") {
      requirePermission(actor, "social.publish");
    } else {
      requirePermission(actor, "social.review");
    }

    const updated = await updateSocialMediaPost({
      ...body,
      reviewerId: actor.id,
      reviewerName: actor.name
    });

    return apiSuccess(updated, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
