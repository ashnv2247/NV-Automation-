import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { deleteUnusedAsset, previewAssetCleanup } from "@/modules/canonical/stage2.service";
import { Stage2ContentType } from "@/modules/media/cloudinary.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await getActiveHumanOperator(request);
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

export async function DELETE(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "media.upload");
    const body = z
      .object({
        asset_id: z.string().uuid(),
        confirm: z.boolean()
      })
      .parse(await parseJsonBody(request));

    return apiSuccess(await deleteUnusedAsset(body.asset_id, body.confirm, actor.name), 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
