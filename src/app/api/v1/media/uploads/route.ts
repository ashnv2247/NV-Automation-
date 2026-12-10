import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { initiateMediaUpload } from "@/modules/media/media.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

const uploadInitSchema = z.object({
  file_name: z.string().min(1).max(160),
  mime_type: z.string(),
  file_size: z.number().int().positive(),
  source_url: z.string().url().optional().nullable(),
  usage_rights: z
    .enum(["authorized", "creative_commons", "owner_provided", "editorial_fair_use", "unknown"])
    .optional()
});

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "media.upload");
    const body = uploadInitSchema.parse(await parseJsonBody(request));
    const result = initiateMediaUpload(body, actor);
    return apiSuccess(result, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
