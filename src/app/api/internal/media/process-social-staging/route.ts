import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { UnauthorizedError } from "@/lib/errors";
import {
  constantTimeTokenEqual,
  processStagedSocialMediaRecord,
  sweepStagedSocialMediaPosts
} from "@/modules/human-review/social-media-staging.service";

function assertAuthorizedInternalWorker(request: Request) {
  const workerSecret = process.env.MEDIA_WORKER_SECRET ?? "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const cronSecret = process.env.CRON_SECRET ?? "";

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    throw new UnauthorizedError("UNAUTHORIZED_WORKER", "Internal worker authorization required.");
  }

  const ok =
    (workerSecret && constantTimeTokenEqual(token, workerSecret)) ||
    (serviceKey && constantTimeTokenEqual(token, serviceKey)) ||
    (cronSecret && constantTimeTokenEqual(token, cronSecret));

  if (!ok) {
    throw new UnauthorizedError("UNAUTHORIZED_WORKER", "Invalid internal worker token.");
  }
}

const bodySchema = z.object({
  record_id: z.string().uuid().optional(),
  sweep: z.boolean().optional(),
  limit: z.number().int().min(1).max(25).optional()
});

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    assertAuthorizedInternalWorker(request);
    const results = await sweepStagedSocialMediaPosts(10);
    return apiSuccess({ swept: results.length, results }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    assertAuthorizedInternalWorker(request);
    const body = bodySchema.parse(await parseJsonBody(request));
    if (body.record_id) {
      const result = await processStagedSocialMediaRecord(body.record_id);
      return apiSuccess(result, 200, requestId);
    }
    const results = await sweepStagedSocialMediaPosts(body.limit ?? 10);
    return apiSuccess({ swept: results.length, results }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
