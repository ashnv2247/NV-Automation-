import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { listAuditLogsFromDb } from "@/modules/audit/audit.service";
import {
  bulkTransitionRecords,
  createCanonicalRecord,
  getCanonicalRecord,
  listCanonicalRecords,
  publishCanonicalRecordToNV,
  updateCanonicalRecord
} from "@/modules/canonical/canonical.service";
import { extractQaDecision, listQaQueue, recordQaDecision } from "@/modules/canonical/qa.service";
import {
  commitPreparedContent,
  listApprovedForPreparation,
  startPreparation,
  updatePreparationDraft
} from "@/modules/canonical/stage2.service";

// Load .env.local if present so integration tests run against the configured Supabase instance
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    const key = m?.[1];
    const val = m?.[2];
    if (key && val !== undefined && !process.env[key]) {
      process.env[key] = val.replace(/^['"]|['"]$/g, "");
    }
  }
}

const hasSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

describe.skipIf(!hasSupabase)("Hive End-to-End Workflow Persistence & QA Audit", () => {
  const createdEventIds: string[] = [];
  const createdBizIds: string[] = [];

  afterAll(async () => {
    const sb = getSupabaseAdmin();
    if (createdEventIds.length > 0) {
      await sb.from("events").delete().in("id", createdEventIds);
    }
    if (createdBizIds.length > 0) {
      await sb.from("businesses").delete().in("id", createdBizIds);
    }
  });

  it("persists bulk business approvals, exposes Stage 2, enforces QA & invalidates on material edit, and records audit logs", async () => {
    const ts = Date.now();
    const b1 = await createCanonicalRecord(
      "business",
      {
        business_name: `[AUDIT-TEST] Coastal Cafe ${ts}-1`,
        business_category: "eats",
        suburb: "Maroubra",
        phone: "0412 000 001",
        description: "Initial short text"
      },
      "AUDIT_TEST"
    );
    const b2 = await createCanonicalRecord(
      "business",
      {
        business_name: `[AUDIT-TEST] Coastal Bakery ${ts}-2`,
        business_category: "eats",
        suburb: "Coogee",
        phone: "0412 000 002",
        description: "Another local business awaiting screening"
      },
      "AUDIT_TEST"
    );
    createdBizIds.push(b1.id, b2.id);

    // 1. Bulk transition with 2 valid IDs + 1 missing ID (partial failure reporting)
    const missingId = "00000000-0000-4000-8000-000000000999";
    const bulkRes = await bulkTransitionRecords(
      "business",
      [b1.id, b2.id, missingId],
      "accepted",
      "Bulk approved in audit test",
      "AUDIT_TEST"
    );
    expect(bulkRes.updated_count).toBe(2);
    expect(bulkRes.failed_count).toBe(1);
    expect(bulkRes.updated_ids).toContain(b1.id);
    expect(bulkRes.updated_ids).toContain(b2.id);

    // Verify DB persistence after bulk approval
    const reloadedB1 = await getCanonicalRecord("business", b1.id);
    expect(reloadedB1.status).toBe("accepted");

    // 2. Verify Stage 2 visibility
    const stage2 = await listApprovedForPreparation({ type: "business", search: `[AUDIT-TEST] Coastal Cafe ${ts}-1` });
    expect(stage2.items.some((i) => i.id === b1.id)).toBe(true);

    // 3. Start Stage 2, update draft, and commit
    const started = await startPreparation("business", b1.id, "AUDIT_TEST");
    const updatedDraft = await updatePreparationDraft(
      "business",
      b1.id,
      {
        description: "A complete, verified local coastal cafe serving specialty coffee and pastries in Maroubra.",
        seo_title: "Coastal Cafe Maroubra",
        image_alt_text: "Coastal Cafe storefront"
      },
      started.preparation_version,
      "Prepared copy and SEO metadata",
      "AUDIT_TEST"
    );
    expect(updatedDraft.preparation_version).toBe(started.preparation_version + 1);

    const committed = await commitPreparedContent(
      "business",
      b1.id,
      { expected_version: updatedDraft.preparation_version, channels: { website: "ready" } },
      "AUDIT_TEST"
    );
    expect(committed.status).toBe("ready_to_publish");
    expect(committed.preparation_status).toBe("ready");

    // 4. Publishing without QA approval MUST be blocked
    await expect(publishCanonicalRecordToNV("business", b1.id, "AUDIT_TEST")).rejects.toThrow(/QA approval/i);

    // 5. Independent QA approval
    const qaQueue = await listQaQueue({ type: "business" });
    expect(qaQueue.some((q) => q.id === b1.id)).toBe(true);

    const qaApproved = await recordQaDecision("business", b1.id, "approve", "Verified details", {
      id: null,
      type: "human",
      label: "AUDIT_QA"
    });
    expect(qaApproved.qa.status).toBe("approved");

    // 6. Material modification invalidates QA approval
    const modified = await updateCanonicalRecord(
      "business",
      b1.id,
      { description: "Updated description after QA approval, which must invalidate QA." },
      "AUDIT_TEST"
    );
    const qaAfterEdit = extractQaDecision(modified.preparation_draft, modified.preparation_version ?? 0);
    expect(qaAfterEdit.status).toBe("pending_qa");

    // 7. Verify publishing stage query includes ready_to_publish
    const pubList = await listCanonicalRecords("business", { stage: "publishing" });
    expect(pubList.items.some((r) => r.id === b1.id)).toBe(true);

    // 8. Verify PostgreSQL audit logs recorded these transitions
    const logs = await listAuditLogsFromDb({ resourceType: "business", limit: 30 });
    expect(logs.some((l) => l.resource_id === b1.id && l.action === "canonical.bulk_transition")).toBe(true);
    expect(logs.some((l) => l.resource_id === b1.id && l.action === "qa.approved")).toBe(true);
    expect(logs.some((l) => l.resource_id === b1.id && l.action === "qa.invalidated")).toBe(true);
  }, 20000);

  it("handles Event single approval, QA rejection, and audit trail", async () => {
    const ts = Date.now();
    const evt = await createCanonicalRecord(
      "event",
      {
        title: `[AUDIT-TEST] Community Market ${ts}`,
        category: "market",
        suburb: "Coogee",
        venue: "Coogee Oval",
        starts_at: "2027-07-01T09:00:00Z",
        description: "A vibrant local community market with fresh produce and artisan stalls."
      },
      "AUDIT_TEST"
    );
    createdEventIds.push(evt.id);

    const approved = await updateCanonicalRecord("event", evt.id, { status: "accepted" }, "AUDIT_TEST");
    expect(approved.status).toBe("accepted");

    const qaRej = await recordQaDecision("event", evt.id, "request_changes", "Add parking info", {
      id: null,
      type: "human",
      label: "AUDIT_QA"
    });
    expect(qaRej.qa.status).toBe("needs_revision");

    const reloaded = await getCanonicalRecord("event", evt.id);
    expect(reloaded.preparation_status).toBe("needs_revision");
  }, 15000);
});
