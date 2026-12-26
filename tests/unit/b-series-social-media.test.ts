import { describe, expect, it } from "vitest";
import { deriveSocialStage } from "@/modules/human-review/social-media.service";
import { evaluateRecordReadiness } from "@/modules/human-review/review-eligibility.service";
import { buildCanonicalAssetPathname } from "@/modules/media/cloudinary.service";
import { SOCIAL_CONTENT_TYPE_META, type SocialMediaPost } from "@/types/social-media";

function makePost(overrides: Partial<SocialMediaPost> = {}): SocialMediaPost {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    title: "Daily Community Planner — 27 Dec",
    caption: "Check out today's local events.",
    hashtags: ["#NeighbourhoodVoice", "#Sydney"],
    platform: "Facebook",
    media_urls: ["https://res.cloudinary.com/demo/image/upload/sample.png"],
    source_url: "https://www.neighbourhoodvoice.com.au/events",
    batch_id: null,
    status: "Pending Review",
    review_feedback: null,
    reviewed_by: null,
    reviewed_at: null,
    published_url: null,
    published_at: null,
    content_type: "daily_planner",
    content_date: "2026-12-27",
    assigned_agent: "B2",
    source_records: [],
    preparation_status: "pending",
    preparation_draft: null,
    preparation_version: 0,
    qa_score: null,
    qa_feedback: null,
    created_by: "B1",
    updated_by: "B1",
    prepared_at: null,
    prepared_by: null,
    qa_completed_at: null,
    qa_completed_by: null,
    created_at: "2026-12-26T00:00:00.000Z",
    updated_at: "2026-12-26T00:00:00.000Z",
    ...overrides
  };
}

describe("B-Series social media workflow", () => {
  it("maps all 8 content types to B2-B9 and T01-T08", () => {
    expect(SOCIAL_CONTENT_TYPE_META.daily_planner.assignedAgent).toBe("B2");
    expect(SOCIAL_CONTENT_TYPE_META.budget_guide.assignedAgent).toBe("B3");
    expect(SOCIAL_CONTENT_TYPE_META.themed_guide.assignedAgent).toBe("B4");
    expect(SOCIAL_CONTENT_TYPE_META.weekend_planner.assignedAgent).toBe("B5");
    expect(SOCIAL_CONTENT_TYPE_META.local_offers.assignedAgent).toBe("B6");
    expect(SOCIAL_CONTENT_TYPE_META.featured_event.assignedAgent).toBe("B7");
    expect(SOCIAL_CONTENT_TYPE_META.business_spotlight.assignedAgent).toBe("B8");
    expect(SOCIAL_CONTENT_TYPE_META.magazine_promotion.assignedAgent).toBe("B9");
  });

  it("derives all 6 workflow stages + archive accurately from DB state", () => {
    expect(deriveSocialStage(makePost({ preparation_status: "pending" }))).toBe("planning");
    expect(deriveSocialStage(makePost({ preparation_status: "in_progress" }))).toBe("preparation");
    expect(deriveSocialStage(makePost({ preparation_status: "needs_revision" }))).toBe("preparation");
    expect(deriveSocialStage(makePost({ preparation_status: "failed" }))).toBe("preparation");
    expect(deriveSocialStage(makePost({ preparation_status: "pending_qa" }))).toBe("qa");
    expect(deriveSocialStage(makePost({ preparation_status: "ready", status: "Pending Review" }))).toBe("human_review");
    expect(deriveSocialStage(makePost({ preparation_status: "ready", status: "Approved" }))).toBe("ready_to_publish");
    expect(deriveSocialStage(makePost({ preparation_status: "ready", status: "Published" }))).toBe("published");
    expect(deriveSocialStage(makePost({ status: "Rejected" }))).toBe("archive");
  });

  it("prevents social_media records from entering website publishing eligibility", () => {
    const eligibility = evaluateRecordReadiness(
      "social_media",
      {
        id: "00000000-0000-0000-0000-000000000002",
        title: "Social Post",
        status: "Approved",
        preparation_status: "ready",
        preparation_version: 1,
        is_published: false
      },
      {
        id: "00000000-0000-0000-0000-000000000003",
        batch_id: "00000000-0000-0000-0000-000000000004",
        content_type: "social_media",
        record_id: "00000000-0000-0000-0000-000000000002",
        decision: "approved",
        reviewed_version: 1,
        reviewer_id: null,
        reviewer_name: "Reviewer",
        rejection_reason: null,
        review_notes: null,
        reviewed_at: "2026-12-26T00:00:00.000Z",
        updated_at: "2026-12-26T00:00:00.000Z"
      }
    );
    expect(eligibility.qa_passed).toBe(true);
    expect(eligibility.eligible_to_publish).toBe(false);
  });

  it("builds predictable Cloudinary assetFolder and publicId paths", () => {
    const fixedDate = new Date("2026-12-27T00:00:00.000Z");
    const social = buildCanonicalAssetPathname("social_media", "post-123", "poster", fixedDate);
    expect(social.assetFolder).toBe("neighbourhood-voice/social-media/2026/12/post-123");
    expect(social.publicId.startsWith("neighbourhood-voice/social-media/2026/12/post-123/poster-")).toBe(true);

    const evt = buildCanonicalAssetPathname("event", "evt-456", "cover", fixedDate);
    expect(evt.assetFolder).toBe("neighbourhood-voice/events/2026/12/evt-456");
  });
});
