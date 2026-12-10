import { randomUUID } from "node:crypto";
import { getOpsStore } from "@/lib/database/store";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { validateExternalHttpUrl } from "@/lib/security/url";
import { recordAuditLog } from "@/modules/audit/audit.service";
import { AuthenticatedActor, MediaAssetRecord } from "@/types/domain";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

export function initiateMediaUpload(
  input: {
    file_name: string;
    mime_type: string;
    file_size: number;
    source_url?: string | null;
    usage_rights?: MediaAssetRecord["usage_rights"];
  },
  actor: AuthenticatedActor
) {
  if (!ALLOWED_MIME_TYPES.has(input.mime_type)) {
    throw new ValidationError("Only JPEG, PNG, and WebP images are allowed.");
  }
  if (input.file_size <= 0 || input.file_size > MAX_MEDIA_BYTES) {
    throw new ValidationError(`File size must be between 1 byte and ${MAX_MEDIA_BYTES} bytes.`);
  }

  const safeSourceUrl = input.source_url ? validateExternalHttpUrl(input.source_url, "source_url") : null;
  const id = randomUUID();
  const safeName = input.file_name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const storagePath = `private/${actor.id}/${id}-${safeName}`;

  const asset: MediaAssetRecord = {
    id,
    content_revision_id: null,
    file_name: safeName,
    mime_type: input.mime_type as MediaAssetRecord["mime_type"],
    storage_path: storagePath,
    file_size: input.file_size,
    width: null,
    height: null,
    source_url: safeSourceUrl,
    usage_rights: input.usage_rights ?? "unknown",
    uploaded_by_agent_id: actor.type === "agent" ? actor.id : null,
    uploaded_by_user_id: actor.type === "human" ? actor.id : null,
    upload_status: "pending",
    created_at: new Date().toISOString()
  };

  getOpsStore().state.mediaAssets.push(asset);

  return {
    media_id: asset.id,
    storage_path: asset.storage_path,
    signed_upload_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/v1/media/uploads/${asset.id}/complete`,
    expires_in_seconds: 900
  };
}

export function completeMediaUpload(
  mediaId: string,
  input: { width?: number | null; height?: number | null; content_revision_id?: string | null },
  actor: AuthenticatedActor
): MediaAssetRecord {
  const store = getOpsStore();
  const asset = store.state.mediaAssets.find((m) => m.id === mediaId);
  if (!asset) throw new NotFoundError("Media upload record not found.");

  if (actor.type === "agent" && asset.uploaded_by_agent_id !== actor.id) {
    throw new ForbiddenError("You can only complete your own media uploads.");
  }

  asset.upload_status = "completed";
  asset.width = input.width ?? null;
  asset.height = input.height ?? null;
  if (input.content_revision_id) {
    asset.content_revision_id = input.content_revision_id;
    const rev = store.state.revisions.find((r) => r.id === input.content_revision_id);
    if (rev && !rev.media.some((m) => m.id === asset.id)) {
      rev.media.push(asset);
    }
  }

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "media.uploaded",
    resourceType: "media_asset",
    resourceId: asset.id,
    afterData: { file_name: asset.file_name, mime_type: asset.mime_type, usage_rights: asset.usage_rights }
  });

  return asset;
}

export function getMediaAssetWithSignedUrl(mediaId: string) {
  const asset = getOpsStore().state.mediaAssets.find((m) => m.id === mediaId);
  if (!asset) throw new NotFoundError("Media asset not found.");
  return {
    ...asset,
    signed_download_url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/v1/media/${asset.id}?download=1`
  };
}
