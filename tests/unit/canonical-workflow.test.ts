import { describe, expect, it } from "vitest";
import { getStageForStatus, isValidTransition } from "@/modules/canonical/workflow";

describe("Canonical 3-Stage Workflow Transitions", () => {
  it("allows valid Stage 1 -> Stage 2 -> Stage 3 transitions", () => {
    expect(isValidTransition("pending_screening", "accepted")).toBe(true);
    expect(isValidTransition("pending_screening", "rejected")).toBe(true);
    expect(isValidTransition("rejected", "pending_screening")).toBe(true);
    expect(isValidTransition("accepted", "preparing")).toBe(true);
    expect(isValidTransition("preparing", "ready_to_publish")).toBe(true);
  });

  it("rejects invalid transitions", () => {
    expect(isValidTransition("pending_screening", "ready_to_publish")).toBe(false);
    expect(isValidTransition("rejected", "ready_to_publish")).toBe(false);
    expect(isValidTransition("accepted", "accepted")).toBe(false);
  });

  it("maps statuses to the 3 stages", () => {
    expect(getStageForStatus("pending_screening")).toBe("screening");
    expect(getStageForStatus("accepted")).toBe("screening");
    expect(getStageForStatus("preparing")).toBe("preparation");
    expect(getStageForStatus("ready_to_publish")).toBe("publishing");
  });
});
