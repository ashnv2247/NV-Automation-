import { describe, expect, it } from "vitest";
import {
  deriveMediaStatus,
  isCloudinaryUrl,
  isValidHttpUrl,
  isValidHttpsMediaUrl,
  resolveDisplayMediaUrl,
  resolveEffectiveMediaUrl
} from "@/modules/media/media-status";

describe("direct Cloudinary MCP media status utilities", () => {
  const cloudUrl = "https://res.cloudinary.com/dsg9cpexc/image/upload/v1/neighbourhood-voice/events/sample.jpg";
  const oldCloudUrl = "https://res.cloudinary.com/dsg9cpexc/image/upload/v1/neighbourhood-voice/events/old.jpg";
  const externalUrl = "https://example.com/photo.jpg";

  it("validates Cloudinary URLs and optional cloud name match", () => {
    expect(isCloudinaryUrl(cloudUrl)).toBe(true);
    expect(isCloudinaryUrl(cloudUrl, "dsg9cpexc")).toBe(true);
    expect(isCloudinaryUrl(cloudUrl, "other-cloud")).toBe(false);
    expect(isCloudinaryUrl("http://res.cloudinary.com/dsg9cpexc/image/upload/a.jpg")).toBe(false);
    expect(isCloudinaryUrl(externalUrl)).toBe(false);
  });

  it("treats permanent_image_url as canonical verified URL and falls back to image_url and cover_image_url", () => {
    // Canonical A-Series record: permanent_image_url always wins over image_url
    expect(
      resolveEffectiveMediaUrl({
        image_url: externalUrl,
        permanent_image_url: oldCloudUrl
      })
    ).toBe(oldCloudUrl);

    expect(
      resolveEffectiveMediaUrl({
        image_url: cloudUrl,
        permanent_image_url: oldCloudUrl
      })
    ).toBe(oldCloudUrl);

    // Direct MCP update: agent writes verified Cloudinary URL to permanent_image_url
    expect(
      resolveEffectiveMediaUrl({
        image_url: null,
        permanent_image_url: cloudUrl
      })
    ).toBe(cloudUrl);

    // Legacy compatibility: image_url used when permanent_image_url is absent
    expect(
      resolveEffectiveMediaUrl({
        image_url: externalUrl,
        permanent_image_url: null
      })
    ).toBe(externalUrl);

    // Magazine cover fallback
    expect(
      resolveEffectiveMediaUrl({
        cover_image_url: "https://drive.google.com/file/d/abc123_def/view"
      })
    ).toBe("https://drive.google.com/thumbnail?id=abc123_def&sz=w1200");
  });

  it("derives accurate UI indicators without extra DB columns", () => {
    expect(deriveMediaStatus({ permanent_image_url: cloudUrl }, "dsg9cpexc")).toEqual({
      state: "available",
      label: "Media available",
      url: cloudUrl,
      isCloudinary: true
    });

    expect(deriveMediaStatus({ image_url: externalUrl })).toEqual({
      state: "available",
      label: "Media available",
      url: externalUrl,
      isCloudinary: false
    });

    expect(deriveMediaStatus({ image_url: null, permanent_image_url: null })).toEqual({
      state: "missing",
      label: "Media missing",
      url: null,
      isCloudinary: false
    });

    expect(deriveMediaStatus({ image_url: "javascript:alert(1)" })).toEqual({
      state: "invalid",
      label: "Media unavailable",
      url: "javascript:alert(1)",
      isCloudinary: false
    });
  });

  it("validates HTTPS URLs strictly and normalizes Google Drive links", () => {
    expect(isValidHttpsMediaUrl(cloudUrl)).toBe(true);
    expect(isValidHttpsMediaUrl("http://example.com/a.jpg")).toBe(false);
    expect(isValidHttpsMediaUrl("https://user:pass@example.com/a.jpg")).toBe(false);
    expect(isValidHttpsMediaUrl("https://localhost/a.jpg")).toBe(false);
    expect(isValidHttpUrl("http://example.com/a.jpg")).toBe(true);
    expect(isValidHttpUrl("not-a-url")).toBe(false);
    expect(resolveDisplayMediaUrl("https://drive.google.com/open?id=xyz789")).toBe(
      "https://drive.google.com/thumbnail?id=xyz789&sz=w1200"
    );
  });
});
