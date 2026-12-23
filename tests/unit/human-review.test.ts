import { describe, expect, it } from "vitest";
import {
  computeBatchStatus,
  evaluateRecordReadiness,
  extractQaSummary,
  isDecisionStale,
  isEventExpired,
  isOfferExpired,
  isQaPassed
} from "@/modules/human-review/review-eligibility.service";

describe("Human Review eligibility & batch status", () => {
  it("detects expired events and offers", () => {
    const now = new Date("2026-12-23T08:00:00Z");
    expect(isEventExpired("2026-12-20T08:00:00Z", null, now)).toBe(true);
    expect(isEventExpired("2026-12-25T08:00:00Z", null, now)).toBe(false);
    expect(isOfferExpired("2026-12-22T23:59:59Z", now)).toBe(true);
    expect(isOfferExpired("2027-01-10T23:59:59Z", now)).toBe(false);
  });

  it("detects stale QA and stale human decisions on version mismatch", () => {
    const qa = extractQaSummary("qa_passed", 2, { qa: { status: "qa_passed", reviewed_version: 1, score: 94 } });
    expect(isQaPassed("qa_passed", 2, qa)).toEqual({ passed: false, stale: true });

    expect(
      isDecisionStale(
        {
          id: "d1",
          batch_id: "b1",
          content_type: "event",
          record_id: "r1",
          decision: "approved",
          reviewed_version: 1,
          reviewer_id: null,
          reviewer_name: "Editor",
          rejection_reason: null,
          review_notes: null,
          reviewed_at: "2026-12-23T00:00:00Z",
          updated_at: "2026-12-23T00:00:00Z"
        },
        2
      )
    ).toBe(true);
  });

  it("evaluates publishing eligibility correctly", () => {
    const now = new Date("2026-12-23T08:00:00Z");
    const ready = evaluateRecordReadiness(
      "event",
      {
        id: "r1",
        title: "Summer Market",
        starts_at: "2027-01-15T06:00:00Z",
        status: "preparing",
        preparation_status: "qa_passed",
        preparation_version: 1,
        is_published: false
      },
      {
        id: "d1",
        batch_id: "b1",
        content_type: "event",
        record_id: "r1",
        decision: "approved",
        reviewed_version: 1,
        reviewer_id: null,
        reviewer_name: "Editor",
        rejection_reason: null,
        review_notes: null,
        reviewed_at: "2026-12-23T00:00:00Z",
        updated_at: "2026-12-23T00:00:00Z"
      },
      now
    );
    expect(ready.eligible_to_publish).toBe(true);
    expect(ready.errors).toEqual([]);
  });

  it("computes batch review_status from persisted counts", () => {
    expect(
      computeBatchStatus({ total: 10, approved: 0, rejected: 0, revisionRequested: 0, published: 0, failed: 0, deferred: 0 })
    ).toBe("awaiting_review");
    expect(
      computeBatchStatus({ total: 10, approved: 4, rejected: 0, revisionRequested: 0, published: 0, failed: 0, deferred: 0 })
    ).toBe("in_review");
    expect(
      computeBatchStatus({ total: 10, approved: 8, rejected: 2, revisionRequested: 0, published: 0, failed: 0, deferred: 0 })
    ).toBe("ready_to_publish");
    expect(
      computeBatchStatus({ total: 10, approved: 8, rejected: 2, revisionRequested: 0, published: 8, failed: 0, deferred: 0 })
    ).toBe("completed");
    expect(
      computeBatchStatus({ total: 10, approved: 8, rejected: 2, revisionRequested: 0, published: 6, failed: 2, deferred: 0 })
    ).toBe("requires_attention");
  });
});
