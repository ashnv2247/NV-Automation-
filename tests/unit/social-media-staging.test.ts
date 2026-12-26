import { describe, expect, it } from "vitest";
import {
  checkSocialQaEligibility,
  validateStagingPath
} from "@/modules/human-review/social-media-staging.service";

describe("social media staging pipeline guards", () => {
  const recordId = "884d6c98-5cb8-40b6-89e9-eedfffecd038";

  it("accepts deterministic single and multi-image staging paths for the matching record and version", () => {
    expect(validateStagingPath(recordId, 1, `social-media/staging/${recordId}/v1/poster.png`)).toBe(
      `social-media/staging/${recordId}/v1/poster.png`
    );
    expect(validateStagingPath(recordId, 2, `social-media/staging/${recordId}/v2/poster-01.png`)).toBe(
      `social-media/staging/${recordId}/v2/poster-01.png`
    );
  });

  it("rejects path traversal, leading slashes, cross-record paths, and stale version paths", () => {
    expect(() => validateStagingPath(recordId, 1, `../${recordId}/v1/poster.png`)).toThrow();
    expect(() => validateStagingPath(recordId, 1, `/social-media/staging/${recordId}/v1/poster.png`)).toThrow();
    expect(() =>
      validateStagingPath(recordId, 1, `social-media/staging/00000000-0000-0000-0000-000000000000/v1/poster.png`)
    ).toThrow();
    expect(() => validateStagingPath(recordId, 2, `social-media/staging/${recordId}/v1/poster.png`)).toThrow();
  });

  it("enforces complete QA eligibility before transitioning to pending_qa", () => {
    const valid = checkSocialQaEligibility({
      mediaUrls: ["https://res.cloudinary.com/dsg9cpexc/image/upload/v1/poster.png"],
      expectedCount: 1,
      caption: "Verified Coogee NYE guide.",
      hashtags: ["#NeighbourhoodVoice"]
    });
    expect(valid.eligible).toBe(true);

    const incompleteMulti = checkSocialQaEligibility({
      mediaUrls: ["https://res.cloudinary.com/dsg9cpexc/image/upload/v1/poster-01.png"],
      expectedCount: 2,
      caption: "Verified Coogee NYE guide.",
      hashtags: ["#NeighbourhoodVoice"]
    });
    expect(incompleteMulti.eligible).toBe(false);

    const missingCaption = checkSocialQaEligibility({
      mediaUrls: ["https://res.cloudinary.com/dsg9cpexc/image/upload/v1/poster.png"],
      expectedCount: 1,
      caption: "   ",
      hashtags: ["#NeighbourhoodVoice"]
    });
    expect(missingCaption.eligible).toBe(false);

    const nonHttps = checkSocialQaEligibility({
      mediaUrls: ["http://insecure.example.com/poster.png"],
      expectedCount: 1,
      caption: "Verified",
      hashtags: ["#NV"]
    });
    expect(nonHttps.eligible).toBe(false);
  });
});
