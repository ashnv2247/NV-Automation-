import { createHash, randomUUID } from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, ValidationError } from "@/lib/errors";

export type Stage2ContentType = "event" | "business" | "offer" | "magazine" | "social_media";
export type AssetPurpose = "cover" | "logo" | "social" | "branded" | "poster";
export type StorageProvider = "cloudinary" | "supabase_fallback";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const FALLBACK_BUCKET = "ops-media";

export interface StoredImageResult {
  storage_provider: StorageProvider;
  public_id: string;
  pathname: string;
  permanent_url: string;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

export function buildCanonicalAssetPathname(
  type: Stage2ContentType,
  recordId: string,
  purpose: AssetPurpose = "cover",
  now: Date = new Date()
): { assetFolder: string; publicId: string; pathname: string } {
  const folder =
    type === "event"
      ? "events"
      : type === "business"
        ? "businesses"
        : type === "offer"
          ? "offers"
          : type === "magazine"
            ? "magazines"
            : "social-media";
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const versionUuid = randomUUID();
  const assetFolder = `neighbourhood-voice/${folder}/${yyyy}/${mm}/${recordId}`;
  const publicId = `${assetFolder}/${purpose}-${versionUuid}`;
  return { assetFolder, publicId, pathname: publicId };
}

export function detectImageFormatAndDimensions(buf: Buffer): {
  mimeType: string;
  width: number | null;
  height: number | null;
} {
  if (buf.length < 12) {
    throw new ValidationError("Image file is too small or corrupted.");
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    const width = buf.length >= 24 ? buf.readUInt32BE(16) : null;
    const height = buf.length >= 24 ? buf.readUInt32BE(20) : null;
    return { mimeType: "image/png", width, height };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    let offset = 2;
    let width: number | null = null;
    let height: number | null = null;
    while (offset + 4 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1] ?? 0;
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9) continue;
      const segLen = buf.readUInt16BE(offset);
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 7 <= buf.length) {
          height = buf.readUInt16BE(offset + 3);
          width = buf.readUInt16BE(offset + 5);
        }
        break;
      }
      if (segLen < 2) break;
      offset += segLen;
    }
    return { mimeType: "image/jpeg", width, height };
  }

  // WebP: RIFF....WEBP
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    let width: number | null = null;
    let height: number | null = null;
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8 " && buf.length >= 30) {
      width = buf.readUInt16LE(26) & 0x3fff;
      height = buf.readUInt16LE(28) & 0x3fff;
    } else if (chunk === "VP8L" && buf.length >= 25) {
      const b0 = buf[21]!;
      const b1 = buf[22]!;
      const b2 = buf[23]!;
      const b3 = buf[24]!;
      width = 1 + (((b1 & 0x3f) << 8) | b0);
      height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    } else if (chunk === "VP8X" && buf.length >= 30) {
      width = 1 + (buf[24]! | (buf[25]! << 8) | (buf[26]! << 16));
      height = 1 + (buf[27]! | (buf[28]! << 8) | (buf[29]! << 16));
    }
    return { mimeType: "image/webp", width, height };
  }

  throw new ValidationError("Unsupported or invalid image binary. Only JPEG, PNG, and WebP are accepted.");
}

export function validateImageBuffer(buf: Buffer, declaredMime?: string): {
  mimeType: string;
  width: number | null;
  height: number | null;
} {
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
    throw new ValidationError("Image file size must be between 1 byte and 10 MB.");
  }
  const detected = detectImageFormatAndDimensions(buf);
  if (!ALLOWED_MIME_TYPES.has(detected.mimeType)) {
    throw new ValidationError("Only JPEG, PNG, and WebP images are supported.");
  }
  if (declaredMime && ALLOWED_MIME_TYPES.has(declaredMime) && declaredMime !== detected.mimeType) {
    // Allow minor mismatch only if both are valid image types, otherwise rely on actual magic bytes
  }
  return detected;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b! >= 16 && b! <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b! >= 64 && b! <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === "::1" || norm === "::") return true;
    if (norm.startsWith("fe80:") || norm.startsWith("fc") || norm.startsWith("fd")) return true;
    if (norm.startsWith("::ffff:")) {
      return isPrivateOrReservedIp(norm.slice("::ffff:".length));
    }
    return false;
  }
  return true;
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ValidationError("Please provide a valid external image URL.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ValidationError("External image URL must use http or https.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal" ||
    host === "169.254.169.254"
  ) {
    throw new ValidationError("Localhost and internal metadata URLs are blocked for security.");
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new ValidationError("Private or reserved IP addresses are blocked for external image imports.");
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (records.length === 0) {
    throw new ValidationError(`Could not resolve hostname: ${host}`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new ValidationError("External image URL resolves to a blocked private network address.");
    }
  }
  return parsed;
}

export async function fetchSafeExternalImage(rawUrl: string): Promise<{
  buffer: Buffer;
  mimeType: string;
  width: number | null;
  height: number | null;
  sourceUrl: string;
}> {
  const safeUrl = await assertSafeExternalUrl(rawUrl);
  const res = await fetch(safeUrl.toString(), {
    redirect: "error",
    signal: AbortSignal.timeout(15000)
  }).catch((err) => {
    throw new ValidationError(
      err instanceof Error ? `Failed to fetch external image: ${err.message}` : "Failed to fetch external image."
    );
  });

  if (!res.ok) {
    throw new ValidationError(`External image URL returned HTTP ${res.status}.`);
  }

  const contentLength = Number(res.headers.get("content-length") ?? "0");
  if (contentLength > MAX_IMAGE_BYTES) {
    throw new ValidationError("External image exceeds maximum permitted size of 10 MB.");
  }

  const arrayBuf = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuf);
  const validated = validateImageBuffer(buffer, res.headers.get("content-type")?.split(";")[0]?.trim());

  return {
    buffer,
    mimeType: validated.mimeType,
    width: validated.width,
    height: validated.height,
    sourceUrl: safeUrl.toString()
  };
}

export async function uploadPermanentImage(params: {
  type: Stage2ContentType;
  recordId: string;
  buffer: Buffer;
  fileName: string;
  declaredMime?: string;
  purpose?: AssetPurpose;
}): Promise<StoredImageResult> {
  const validated = validateImageBuffer(params.buffer, params.declaredMime);
  const { assetFolder, publicId } = buildCanonicalAssetPathname(
    params.type,
    params.recordId,
    params.purpose ?? (params.type === "social_media" ? "poster" : "cover")
  );
  const ext = validated.mimeType === "image/png" ? "png" : validated.mimeType === "image/webp" ? "webp" : "jpg";

  if (isCloudinaryConfigured()) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
    const apiKey = process.env.CLOUDINARY_API_KEY!;
    const apiSecret = process.env.CLOUDINARY_API_SECRET!;
    const timestamp = Math.floor(Date.now() / 1000);
    const sigBase = `asset_folder=${assetFolder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash("sha1").update(sigBase).digest("hex");

    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(params.buffer)], { type: validated.mimeType }), `${params.fileName || "image"}.${ext}`);
    form.append("api_key", apiKey);
    form.append("asset_folder", assetFolder);
    form.append("timestamp", String(timestamp));
    form.append("public_id", publicId);
    form.append("signature", signature);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(20000)
    });
    const json = (await res.json()) as {
      secure_url?: string;
      public_id?: string;
      width?: number;
      height?: number;
      bytes?: number;
      error?: { message?: string };
    };

    if (!res.ok || !json.secure_url) {
      throw new AppError("CLOUDINARY_UPLOAD_ERROR", json.error?.message || "Cloudinary upload failed.", 502);
    }

    return {
      storage_provider: "cloudinary",
      public_id: json.public_id ?? publicId,
      pathname: `${publicId}.${ext}`,
      permanent_url: json.secure_url,
      mime_type: validated.mimeType,
      file_size: json.bytes ?? params.buffer.length,
      width: json.width ?? validated.width,
      height: json.height ?? validated.height
    };
  }

  // Fallback to Supabase Storage when Cloudinary credentials are not set in local dev/test
  const sb = getSupabaseAdmin();
  const storagePath = `${publicId}.${ext}`;
  const { error: uploadErr } = await sb.storage.from(FALLBACK_BUCKET).upload(storagePath, params.buffer, {
    contentType: validated.mimeType,
    upsert: false
  });
  if (uploadErr) {
    throw new AppError("STORAGE_UPLOAD_ERROR", uploadErr.message, 500);
  }

  const { data: pub } = sb.storage.from(FALLBACK_BUCKET).getPublicUrl(storagePath);
  const { data: signed } = await sb.storage.from(FALLBACK_BUCKET).createSignedUrl(storagePath, 60 * 60 * 24 * 365);

  return {
    storage_provider: "supabase_fallback",
    public_id: storagePath,
    pathname: storagePath,
    permanent_url: signed?.signedUrl ?? pub.publicUrl,
    mime_type: validated.mimeType,
    file_size: params.buffer.length,
    width: validated.width,
    height: validated.height
  };
}

export async function destroyStoredImage(provider: StorageProvider, publicId: string): Promise<void> {
  if (provider === "cloudinary" && isCloudinaryConfigured()) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
    const apiKey = process.env.CLOUDINARY_API_KEY!;
    const apiSecret = process.env.CLOUDINARY_API_SECRET!;
    const timestamp = Math.floor(Date.now() / 1000);
    const sigBase = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash("sha1").update(sigBase).digest("hex");

    const form = new FormData();
    form.append("public_id", publicId);
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("signature", signature);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) {
      throw new AppError("CLOUDINARY_DELETE_ERROR", `Failed to delete Cloudinary asset ${publicId}`, 502);
    }
    return;
  }

  if (provider === "supabase_fallback") {
    const sb = getSupabaseAdmin();
    await sb.storage.from(FALLBACK_BUCKET).remove([publicId]);
  }
}
