export type DerivedMediaState = "available" | "missing" | "invalid";

export interface DerivedMediaStatus {
  state: DerivedMediaState;
  label: string;
  url: string | null;
  isCloudinary: boolean;
}

/**
 * Normalizes a displayable HTTP(S) media URL (converting Google Drive viewer links
 * into direct thumbnail URLs for magazine covers/previews).
 */
export function resolveDisplayMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${fileMatch[1]}&sz=w1200`;
  }
  const idMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
  if (idMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${idMatch[1]}&sz=w1200`;
  }
  return trimmed;
}

/**
 * Checks whether a URL is a valid HTTPS Cloudinary asset URL.
 * When `expectedCloudName` is provided, verifies the cloud path segment matches.
 */
export function isCloudinaryUrl(
  url: string | null | undefined,
  expectedCloudName?: string
): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.hostname.toLowerCase() !== "res.cloudinary.com") return false;
  if (expectedCloudName) {
    const firstSegment = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    return firstSegment.toLowerCase() === expectedCloudName.trim().toLowerCase();
  }
  return true;
}

/**
 * Returns true if the string is a syntactically valid HTTP or HTTPS URL
 * without embedded credentials.
 */
export function isValidHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns true if the string is a valid HTTPS URL (suitable for permanent media).
 */
export function isValidHttpsMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the effective display/publishing media URL from existing canonical fields
 * without requiring any new database columns or intermediate uploads:
 *
 * 1. `permanent_image_url` — canonical verified media URL for migrated A-Series content.
 * 2. `cover_image_url` — magazines cover URL.
 * 3. `image_url` — legacy / direct URL compatibility without triggering re-upload.
 * 4. `signed_image_url` — temporary fallback for legacy `image_path` records.
 */
export function resolveEffectiveMediaUrl(input: {
  image_url?: string | null;
  permanent_image_url?: string | null;
  cover_image_url?: string | null;
  signed_image_url?: string | null;
}): string | null {
  const permanentUrl = resolveDisplayMediaUrl(input.permanent_image_url);
  const coverUrl = resolveDisplayMediaUrl(input.cover_image_url);
  const imageUrl = resolveDisplayMediaUrl(input.image_url);
  const signedUrl = resolveDisplayMediaUrl(input.signed_image_url);

  if (permanentUrl) return permanentUrl;
  if (coverUrl) return coverUrl;
  if (imageUrl) return imageUrl;
  return signedUrl;
}

/**
 * Derives a simple, accurate UI/QA media availability indicator purely from
 * existing record URLs — no extra persistent media status columns required.
 */
export function deriveMediaStatus(
  input: {
    image_url?: string | null;
    permanent_image_url?: string | null;
    cover_image_url?: string | null;
    signed_image_url?: string | null;
    media_urls?: string[] | null;
  },
  expectedCloudName?: string
): DerivedMediaStatus {
  const firstSocial = Array.isArray(input.media_urls) && input.media_urls.length > 0
    ? resolveDisplayMediaUrl(input.media_urls[0])
    : null;

  const candidate =
    resolveEffectiveMediaUrl(input) ?? firstSocial;

  if (!candidate) {
    return {
      state: "missing",
      label: "Media missing",
      url: null,
      isCloudinary: false
    };
  }

  if (!isValidHttpUrl(candidate)) {
    return {
      state: "invalid",
      label: "Media unavailable",
      url: candidate,
      isCloudinary: false
    };
  }

  return {
    state: "available",
    label: "Media available",
    url: candidate,
    isCloudinary: isCloudinaryUrl(candidate, expectedCloudName)
  };
}
