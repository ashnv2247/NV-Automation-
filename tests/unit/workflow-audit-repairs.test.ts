import { describe, expect, it } from "vitest";
import { extractQaDecision, invalidateQaInDraft } from "@/modules/canonical/qa.service";
import { assessRecordReadiness, Stage2Record } from "@/modules/canonical/stage2.service";
import { isValidTransition, QA_STATUS_LABELS } from "@/modules/canonical/workflow";

function makeStage2Event(overrides: Partial<Stage2Record> = {}): Stage2Record {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    content_type: "event",
    title: "Test Community Event",
    slug: "test-community-event",
    short_description: "Short summary",
    description: "A complete community event description that is well over twenty-five characters.",
    category: "community",
    suburb: "Maroubra",
    venue: "Maroubra Beach",
    starts_at: "2027-06-15T10:00:00Z",
    ends_at: null,
    source_url: "https://www.randwick.nsw.gov.au",
    image_url: null,
    image_path: null,
    permanent_image_url: null,
    image_public_id: null,
    image_storage_provider: null,
    batch_id: null,
    batch_name: null,
    status: "accepted",
    approved_at: "2026-12-18T00:00:00Z",
    approved_by: "human",
    preparation_status: "in_progress",
    preparation_draft: null,
    original_snapshot: null,
    preparation_version: 1,
    preparation_notes: null,
    prepared_at: null,
    prepared_by: null,
    committed_at: null,
    committed_by: null,
    website_status: "pending",
    facebook_status: "not_selected",
    instagram_status: "not_selected",
    email_status: "not_selected",
    is_published: false,
    published_url: null,
    published_at: null,
    created_at: "2026-12-18T00:00:00Z",
    updated_at: "2026-12-18T00:00:00Z",
    ...overrides
  };
}

describe("Workflow Audit Repairs — QA & Readiness", () => {
  it("tracks version-bound QA decisions and invalidates when version changes", () => {
    const draftWithQa = {
      _qa: {
        status: "approved",
        version: 1,
        reviewed_at: "2026-12-18T10:00:00Z",
        reviewed_by: "Demo Administrator",
        notes: "Looks good"
      }
    };

    expect(extractQaDecision(draftWithQa, 1).status).toBe("approved");
    const stale = extractQaDecision(draftWithQa, 2);
    expect(stale.status).toBe("pending_qa");
    expect(stale.invalidated_reason).toContain("version changed");

    const invalidated = invalidateQaInDraft(draftWithQa, "Material content modified");
    expect((invalidated?._qa as { status: string }).status).toBe("pending_qa");
    expect(QA_STATUS_LABELS.approved).toBe("QA Approved");
  });

  it("treats missing or external Cloudinary images as optional warnings for website/facebook/email", () => {
    const noImage = assessRecordReadiness("event", makeStage2Event());
    expect(noImage.commit_eligible).toBe(true);
    expect(noImage.completeness).toBe("complete");
    expect(noImage.warnings?.length).toBeGreaterThan(0);
    expect(noImage.channel_eligibility.website.eligible).toBe(true);
    expect(noImage.channel_eligibility.instagram.eligible).toBe(false);

    const extImage = assessRecordReadiness(
      "event",
      makeStage2Event({ image_url: "https://www.randwick.nsw.gov.au/poster.jpg" })
    );
    expect(extImage.image_status).toBe("external_only");
    expect(extImage.commit_eligible).toBe(true);
    expect(extImage.channel_eligibility.website.eligible).toBe(true);
  });

  it("enforces authoritative state transitions", () => {
    expect(isValidTransition("pending_screening", "accepted")).toBe(true);
    expect(isValidTransition("accepted", "preparing")).toBe(true);
    expect(isValidTransition("preparing", "ready_to_publish")).toBe(true);
    expect(isValidTransition("pending_screening", "ready_to_publish")).toBe(false);
  });
});
