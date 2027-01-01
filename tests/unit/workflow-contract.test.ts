import { describe, expect, it } from "vitest";
import {
  AGENT_DISPLAY_NAMES,
  buildFactualTimeline,
  buildWorkflowWritePatch,
  getResearchAgentForType,
  getResponsibleAgentForState,
  isErrorWorkflowStatus,
  isProcessingWorkflowStatus,
  isTerminalWorkflowStatus,
  isValidUnifiedTransition,
  resolveWorkflowStatus,
  UNIFIED_WORKFLOW_STATES,
  WORKFLOW_STATES
} from "@/modules/canonical/workflow-contract";

describe("Unified A-Series workflow contract", () => {
  it("defines all 13 canonical workflow states with metadata and proper agent names", () => {
    expect(UNIFIED_WORKFLOW_STATES).toHaveLength(13);
    for (const s of UNIFIED_WORKFLOW_STATES) {
      expect(WORKFLOW_STATES[s].value).toBe(s);
      expect(WORKFLOW_STATES[s].label.length).toBeGreaterThan(0);
      expect(WORKFLOW_STATES[s].description.length).toBeGreaterThan(0);
    }

    expect(getResearchAgentForType("event")).toBe("A1 — Event Research");
    expect(getResearchAgentForType("business")).toBe("A2 — Business Research");
    expect(getResearchAgentForType("offer")).toBe("A3 — Offer Research");
    expect(getResponsibleAgentForState("pending_screening")).toBe("A4 — Content Screening");
    expect(getResponsibleAgentForState("pending_preparation")).toBe("A5 — Content Preparation");
    expect(getResponsibleAgentForState("pending_qa")).toBe("A6 — Quality Assurance");
    expect(getResponsibleAgentForState("pending_human_review")).toBe("Human Reviewer");
    expect(getResponsibleAgentForState("approved_for_publishing")).toBe("Website Publishing");
    expect(AGENT_DISPLAY_NAMES.A6).toBe("A6 — Quality Assurance");
  });

  it("enforces valid and invalid transitions and terminal/processing/error flags", () => {
    // Full happy path: pending_screening -> screening -> pending_preparation -> preparing -> pending_qa -> qa_in_progress -> pending_human_review -> approved_for_publishing -> publishing -> published
    expect(isValidUnifiedTransition("pending_screening", "screening")).toBe(true);
    expect(isValidUnifiedTransition("screening", "pending_preparation")).toBe(true);
    expect(isValidUnifiedTransition("pending_preparation", "preparing")).toBe(true);
    expect(isValidUnifiedTransition("preparing", "pending_qa")).toBe(true);
    expect(isValidUnifiedTransition("pending_qa", "qa_in_progress")).toBe(true);
    expect(isValidUnifiedTransition("qa_in_progress", "needs_revision")).toBe(true);
    expect(isValidUnifiedTransition("needs_revision", "preparing")).toBe(true);
    expect(isValidUnifiedTransition("qa_in_progress", "pending_human_review")).toBe(true);
    expect(isValidUnifiedTransition("pending_human_review", "approved_for_publishing")).toBe(true);
    expect(isValidUnifiedTransition("approved_for_publishing", "publishing")).toBe(true);
    expect(isValidUnifiedTransition("publishing", "published")).toBe(true);
    expect(isValidUnifiedTransition("publishing", "publish_failed")).toBe(true);
    expect(isValidUnifiedTransition("publish_failed", "publishing")).toBe(true);

    // Prevent stage skipping
    expect(isValidUnifiedTransition("pending_screening", "published")).toBe(false);
    expect(isValidUnifiedTransition("pending_preparation", "approved_for_publishing")).toBe(false);
    expect(isValidUnifiedTransition("pending_qa", "published")).toBe(false);
    expect(isValidUnifiedTransition("pending_human_review", "published")).toBe(false);
    expect(isValidUnifiedTransition("rejected", "published")).toBe(false);
    expect(isValidUnifiedTransition("rejected", "approved_for_publishing")).toBe(false);

    // Classification helpers
    expect(isTerminalWorkflowStatus("published")).toBe(true);
    expect(isTerminalWorkflowStatus("rejected")).toBe(true);
    expect(isTerminalWorkflowStatus("pending_qa")).toBe(false);
    expect(isProcessingWorkflowStatus("screening")).toBe(true);
    expect(isProcessingWorkflowStatus("preparing")).toBe(true);
    expect(isProcessingWorkflowStatus("qa_in_progress")).toBe(true);
    expect(isProcessingWorkflowStatus("publishing")).toBe(true);
    expect(isErrorWorkflowStatus("needs_revision")).toBe(true);
    expect(isErrorWorkflowStatus("publish_failed")).toBe(true);
  });

  it("prefers authoritative workflow_status column when present and safely adapts live legacy combinations", () => {
    expect(
      resolveWorkflowStatus({
        workflow_status: "pending_human_review",
        status: "pending",
        preparation_status: "pending"
      })
    ).toEqual({
      workflow_status: "pending_human_review",
      source: "workflow_status",
      is_ambiguous: false
    });

    // Exact live distributions observed in ycufxocevruavnwxfzvy
    expect(resolveWorkflowStatus({ status: "approved", preparation_status: "qa_passed", is_published: true }).workflow_status).toBe("published");
    expect(resolveWorkflowStatus({ status: "preparing", preparation_status: "screened", is_published: false }).workflow_status).toBe("pending_preparation");
    expect(resolveWorkflowStatus({ status: "preparing", preparation_status: "qa_passed", is_published: false }).workflow_status).toBe("pending_human_review");
    expect(resolveWorkflowStatus({ status: "preparing", preparation_status: "qa_failed", is_published: false }).workflow_status).toBe("needs_revision");
    expect(resolveWorkflowStatus({ status: "rejected", preparation_status: "pending", is_published: false }).workflow_status).toBe("rejected");
    expect(resolveWorkflowStatus({ status: "pending", preparation_status: "pending", is_published: false }).workflow_status).toBe("pending_screening");
    expect(resolveWorkflowStatus({ status: "approved", is_published: false, last_publish_error: "502 timeout" }).workflow_status).toBe("publish_failed");
    expect(resolveWorkflowStatus({ status: "approved", is_published: false, last_publish_error: null }).workflow_status).toBe("approved_for_publishing");

    // Ambiguous historical row flags is_ambiguous=true without fabricating QA/approval
    const amb = resolveWorkflowStatus({ status: "preparing", preparation_status: "pending", is_published: false });
    expect(amb.workflow_status).toBe("pending_preparation");
    expect(amb.is_ambiguous).toBe(true);
  });

  it("builds authoritative or compatibility write patches cleanly", () => {
    expect(buildWorkflowWritePatch("approved_for_publishing", true)).toEqual({
      workflow_status: "approved_for_publishing"
    });
    expect(buildWorkflowWritePatch("needs_revision", false)).toEqual({
      status: "preparing",
      preparation_status: "needs_revision"
    });
    expect(buildWorkflowWritePatch("rejected", false)).toEqual({
      status: "rejected"
    });
  });

  it("builds strictly factual timelines without fabricating missing historic events", () => {
    const empty = buildFactualTimeline("event", {
      created_at: "2026-12-20T00:00:00Z",
      created_by: "A1",
      preparation_version: 0,
      preparation_status: "qa_passed",
      is_published: false
    });
    expect(empty.entries).toHaveLength(1);
    expect(empty.entries[0]?.label).toBe("Research record created");
    expect(empty.missingNotes.some((n) => n.includes("QA timestamp"))).toBe(true);

    const rich = buildFactualTimeline(
      "event",
      {
        created_at: "2026-12-20T00:00:00Z",
        created_by: "A1",
        prepared_at: "2026-12-20T01:00:00Z",
        prepared_by: "A5",
        preparation_version: 2,
        preparation_draft: { qa: { status: "qa_passed", reviewed_by: "A6", reviewed_at: "2026-12-20T02:00:00Z", score: 96, reviewed_version: 2 } },
        is_published: true,
        published_at: "2026-12-20T04:00:00Z",
        published_url: "https://www.neighbourhoodvoice.com.au/events/sample"
      },
      [
        {
          id: "dec-1",
          decision: "approved",
          reviewed_version: 2,
          reviewer_name: "Editor",
          rejection_reason: null,
          review_notes: "Looks good",
          reviewed_at: "2026-12-20T03:00:00Z"
        }
      ]
    );
    expect(rich.entries.map((e) => e.label)).toEqual([
      "Research record created",
      "Content prepared (v2)",
      "QA approved",
      "Human review approved",
      "Published to Neighbourhood Voice"
    ]);
  });
});
