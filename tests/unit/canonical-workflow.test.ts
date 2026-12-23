import { describe, expect, it } from "vitest";
import { isValidTransition, WORKFLOW_STATUS_LABELS } from "@/modules/canonical/workflow";

describe("Standalone table workflow transitions", () => {
  it("allows pending -> preparing, approved, or rejected", () => {
    expect(isValidTransition("pending", "preparing")).toBe(true);
    expect(isValidTransition("pending", "approved")).toBe(true);
    expect(isValidTransition("pending", "rejected")).toBe(true);
  });

  it("allows preparing -> approved, rejected, or pending", () => {
    expect(isValidTransition("preparing", "approved")).toBe(true);
    expect(isValidTransition("preparing", "rejected")).toBe(true);
    expect(isValidTransition("preparing", "pending")).toBe(true);
  });

  it("allows reopening rejected -> pending and rejects invalid self-transitions", () => {
    expect(isValidTransition("rejected", "pending")).toBe(true);
    expect(isValidTransition("rejected", "approved")).toBe(false);
    expect(isValidTransition("pending", "pending")).toBe(false);
  });

  it("exposes labels for all 4 statuses", () => {
    expect(Object.keys(WORKFLOW_STATUS_LABELS)).toEqual(["pending", "preparing", "approved", "rejected"]);
  });
});
