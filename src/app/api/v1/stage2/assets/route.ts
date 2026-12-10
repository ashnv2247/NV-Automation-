import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { ValidationError } from "@/lib/errors";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { deleteUnusedAsset, previewAssetCleanup, uploadStage2Asset } from "@/modules/canonical/stage2.service";
import { AssetPurpose, Stage2ContentType } from "@/modules/media/cloudinary.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "media.read");
    const url = new URL(request.url);
    const type = (url.searchParams.get("type") || undefined) as Stage2ContentType | undefined;
    const yearParam = url.searchParams.get("year");
    const daysParam = url.searchParams.get("older_than_days");

    const preview = await previewAssetCleanup({
      type,
      year: yearParam ? Number(yearParam) : undefined,
      older_than_days: daysParam ? Number(daysParam) : undefined
    });
    return apiSuccess(preview, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "media.upload");

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = z
        .object({
          type: z.enum(["event", "business", "offer"]),
          id: z.string().uuid(),
          image_url: z.string().url(),
          purpose: z.enum(["cover", "logo", "social", "branded"]).optional()
        })
        .parse(await parseJsonBody(request));

      const result = await uploadStage2Asset({
        type: body.type,
        id: body.id,
        externalUrl: body.image_url,
        purpose: body.purpose,
        actorLabel: actor.agent_code
      });
      return apiSuccess(result, 200, requestId);
    }

    const formData = await request.formData();
    const type = formData.get("type") as Stage2ContentType | null;
    const id = formData.get("id") as string | null;
    const purpose = (formData.get("purpose") as AssetPurpose | null) ?? "cover";
    const file = formData.get("file");

    if (type !== "event" && type !== "business" && type !== "offer") {
      throw new ValidationError("Valid type ('event', 'business', or 'offer') is required.");
    }
    if (!id) throw new ValidationError("Record id is required.");
    if (!(file instanceof File)) throw new ValidationError("Image file is required.");

    const buf = Buffer.from(await file.arrayBuffer());
    const result = await uploadStage2Asset({
      type,
      id,
      buffer: buf,
      fileName: file.name,
      declaredMime: file.type,
      purpose,
      actorLabel: actor.agent_code
    });
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

export async function DELETE(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "media.upload");
    const body = z
      .object({
        asset_id: z.string().uuid(),
        confirm: z.boolean()
      })
      .parse(await parseJsonBody(request));

    const result = await deleteUnusedAsset(body.asset_id, body.confirm, actor.agent_code);
    return apiSuccess(result, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
