import { apiError, apiSuccess, createRequestId } from "@/lib/api/response";
import { ValidationError } from "@/lib/errors";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { uploadCanonicalImage } from "@/modules/canonical/canonical.service";
import { CanonicalContentType } from "@/modules/canonical/workflow";
import { fetchSafeExternalImage } from "@/modules/media/cloudinary.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "media.upload");

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { type?: CanonicalContentType; id?: string; image_url?: string };
      const { type, id, image_url } = body;
      if (type !== "event" && type !== "business") {
        throw new ValidationError("Valid type ('event' or 'business') is required.");
      }
      if (!id) throw new ValidationError("Record id is required.");
      if (!image_url) throw new ValidationError("image_url is required.");

      const fetched = await fetchSafeExternalImage(image_url);
      const ext = fetched.mimeType === "image/png" ? "png" : fetched.mimeType === "image/webp" ? "webp" : "jpg";
      const updated = await uploadCanonicalImage(
        type,
        id,
        fetched.buffer,
        `agent-import.${ext}`,
        fetched.mimeType,
        actor.agent_code,
        fetched.sourceUrl
      );
      return apiSuccess(updated, 200, requestId);
    }

    const formData = await request.formData();
    const type = formData.get("type") as CanonicalContentType | null;
    const id = formData.get("id") as string | null;
    const file = formData.get("file");

    if (type !== "event" && type !== "business") {
      throw new ValidationError("Valid type ('event' or 'business') is required.");
    }
    if (!id) {
      throw new ValidationError("Record id is required.");
    }
    if (!(file instanceof File)) {
      throw new ValidationError("Image file is required.");
    }

    const arrayBuf = await file.arrayBuffer();
    const updated = await uploadCanonicalImage(
      type,
      id,
      Buffer.from(arrayBuf),
      file.name,
      file.type,
      actor.agent_code
    );

    return apiSuccess(updated, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
