import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Load .env.local for integration test execution against local Docker Supabase
beforeAll(() => {
  const envPath = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([^#=]+)=(.*)$/);
      if (m && !process.env[m[1]!.trim()]) {
        process.env[m[1]!.trim()] = m[2]!.trim().replace(/^["']|["']$/g, "");
      }
    }
  }
});
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import {
  assertSafeExternalUrl,
  buildCanonicalAssetPathname,
  validateImageBuffer
} from "@/modules/media/cloudinary.service";
import {
  assessRecordReadiness,
  commitBatchEligible,
  commitPreparedContent,
  deleteUnusedAsset,
  inspectStage2Record,
  listBatchPreparationSummaries,
  previewAssetCleanup,
  reopenPreparation,
  setChannelReadiness,
  startPreparation,
  updatePreparationDraft,
  uploadStage2Asset
} from "@/modules/canonical/stage2.service";
import { createCanonicalRecord, bulkTransitionRecords } from "@/modules/canonical/canonical.service";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const createdEventIds: string[] = [];

afterAll(async () => {
  const sb = getSupabaseAdmin();
  if (createdEventIds.length > 0) {
    await sb.from("canonical_assets").delete().in("record_id", createdEventIds);
    await sb.from("events").delete().in("id", createdEventIds);
  }
});

describe("Stage 2 Content Preparation, Cloudinary Storage & AGENT.md Contract", () => {
  it("validates image magic bytes and rejects invalid payloads", () => {
    const info = validateImageBuffer(TINY_PNG, "image/png");
    expect(info.mimeType).toBe("image/png");
    expect(info.width).toBe(1);
    expect(info.height).toBe(1);

    expect(() => validateImageBuffer(Buffer.from("not-an-image"), "image/png")).toThrow();
  });

  it("blocks SSRF localhost and private IP URLs for external image imports", async () => {
    await expect(assertSafeExternalUrl("http://localhost:3000/test.png")).rejects.toThrow();
    await expect(assertSafeExternalUrl("http://127.0.0.1/secret.png")).rejects.toThrow();
    await expect(assertSafeExternalUrl("http://169.254.169.254/latest/meta-data")).rejects.toThrow();
    await expect(assertSafeExternalUrl("http://192.168.1.10/img.png")).rejects.toThrow();
  });

  it("generates predictable versioned Cloudinary asset pathnames", () => {
    const id = randomUUID();
    const { publicId } = buildCanonicalAssetPathname("event", id, "branded", new Date("2026-12-10T00:00:00Z"));
    expect(publicId).toMatch(new RegExp(`^neighbourhood-voice/events/2026/12/${id}/branded-`));
  });

  it("Scenarios B, C, G, I, J: draft versioning, optimistic concurrency, Cloudinary upload, commit, reopen, and safe cleanup", async () => {
    const evt = await createCanonicalRecord(
      "event",
      {
        title: `Stage 2 Test Event ${Date.now()}`,
        description: "Initial short text",
        suburb: "Maroubra",
        venue: "Maroubra Beach",
        starts_at: "2027-06-15T10:00:00Z",
        source_url: "https://www.randwick.nsw.gov.au"
      },
      "W01_TEST"
    );
    createdEventIds.push(evt.id);

    // Approve in Stage 1
    await bulkTransitionRecords("event", [evt.id], "accepted", "Approved for Stage 2", "human");

    // Start Stage 2 preparation
    const started = await startPreparation("event", evt.id, "W01_STAGE2");
    expect(started.preparation_status).toBe("in_progress");
    expect(started.preparation_version).toBe(1);
    expect(started.original_snapshot).toBeTruthy();

    // Fail commit because description is too short & no permanent image
    await expect(
      commitPreparedContent("event", evt.id, { expected_version: 1 }, "W01_STAGE2")
    ).rejects.toThrow();

    // Update draft with valid description
    const updated = await updatePreparationDraft(
      "event",
      evt.id,
      { description: "A complete, accurate community beach cleanup event at Maroubra Beach for local families." },
      1,
      "Improved description without fabricating facts",
      "W01_STAGE2"
    );
    expect(updated.preparation_version).toBe(2);

    // Scenario G: Concurrent edit with stale version must fail with VERSION_CONFLICT
    await expect(
      updatePreparationDraft("event", evt.id, { description: "Stale overwrite attempt" }, 1, null, "AGENT_2")
    ).rejects.toThrow(/VERSION_CONFLICT/);

    // Upload permanent image (first cover, then replace with branded)
    const firstUpload = await uploadStage2Asset({
      type: "event",
      id: evt.id,
      buffer: TINY_PNG,
      fileName: "initial.png",
      declaredMime: "image/png",
      purpose: "cover",
      actorLabel: "W01_STAGE2"
    });
    expect(firstUpload.record.permanent_image_url).toBeTruthy();

    const secondUpload = await uploadStage2Asset({
      type: "event",
      id: evt.id,
      buffer: TINY_PNG,
      fileName: "branded.png",
      declaredMime: "image/png",
      purpose: "branded",
      actorLabel: "W01_STAGE2"
    });
    expect(secondUpload.asset.purpose).toBe("branded");

    // Inspect diff before commit
    const detail = await inspectStage2Record("event", evt.id);
    expect(detail.changed_fields).toContain("description");
    expect(detail.readiness.commit_eligible).toBe(true);

    // Scenario E: Commit & set Website + Facebook ready, Instagram not_selected, Email pending (no auto-publish!)
    const committed = await commitPreparedContent(
      "event",
      evt.id,
      {
        expected_version: 2,
        channels: {
          website: "ready",
          facebook: "ready",
          instagram: "not_selected",
          email: "pending"
        },
        notes: "Ready for website and Facebook"
      },
      "W01_STAGE2"
    );
    expect(committed.preparation_status).toBe("ready");
    expect(committed.status).toBe("ready_to_publish");
    expect(committed.website_status).toBe("ready");
    expect(committed.facebook_status).toBe("ready");
    expect(committed.instagram_status).toBe("not_selected");
    expect(committed.email_status).toBe("pending");
    expect(committed.is_published).toBe(false);

    // Scenario I: Active asset cannot be deleted; replaced asset can be previewed & deleted safely
    await expect(deleteUnusedAsset(secondUpload.asset.id, true, "W01_STAGE2")).rejects.toThrow(/still referenced/);
    const cleanup = await previewAssetCleanup({ type: "event" });
    expect(cleanup.candidates.some((c) => c.id === firstUpload.asset.id)).toBe(true);
    const del = await deleteUnusedAsset(firstUpload.asset.id, true, "W01_STAGE2");
    expect(del.deleted).toBe(true);

    // Scenario J: Reopen committed record preserves is_published / channel statuses
    const reopened = await reopenPreparation("event", evt.id, "Need updated poster", "W01_STAGE2");
    expect(reopened.preparation_status).toBe("needs_revision");
    expect(reopened.website_status).toBe("ready");
  });

  it("Scenario D: Partial batch commitment commits eligible records and reports incomplete ones", async () => {
    const batchId = randomUUID();
    const validEvt = await createCanonicalRecord(
      "event",
      {
        title: `Batch Valid Event ${Date.now()}`,
        description: "Complete community workshop description for Maroubra residents.",
        suburb: "Maroubra",
        venue: "Lionel Bowen Library",
        starts_at: "2027-07-01T10:00:00Z"
      },
      "W01_BATCH"
    );
    const incompleteEvt = await createCanonicalRecord(
      "event",
      {
        title: `Batch Incomplete Event ${Date.now()}`,
        description: "Too short",
        suburb: "Coogee",
        starts_at: "2027-07-02T10:00:00Z"
      },
      "W01_BATCH"
    );
    createdEventIds.push(validEvt.id, incompleteEvt.id);

    const sb = getSupabaseAdmin();
    await sb
      .from("events")
      .update({ batch_id: batchId, batch_name: "Test Batch Dec 2026", status: "accepted" })
      .in("id", [validEvt.id, incompleteEvt.id]);

    await uploadStage2Asset({
      type: "event",
      id: validEvt.id,
      buffer: TINY_PNG,
      fileName: "valid.png",
      declaredMime: "image/png",
      actorLabel: "W01_BATCH"
    });

    const batchRes = await commitBatchEligible("event", batchId, { channels: { website: "ready" } }, "W01_BATCH");
    expect(batchRes.committed_count).toBe(1);
    expect(batchRes.failed_count).toBe(1);

    const summaries = await listBatchPreparationSummaries(batchId);
    expect(summaries.length).toBe(1);
    expect(summaries[0].total_approved).toBe(2);
    expect(summaries[0].ready).toBe(1);
    expect(summaries[0].needs_revision).toBe(1);

    // Channel readiness guard rejects 'published' in Stage 2
    await expect(setChannelReadiness("event", validEvt.id, { website: "published" }, "W01_BATCH")).rejects.toThrow();

    // Readiness check flags unapproved records
    const r = assessRecordReadiness("event", { ...validEvt, status: "pending_screening" } as never);
    expect(r.is_approved).toBe(false);
  });

  it("Documentation test: AGENT.md and AGENTS.md exist, document real endpoints/tables, and contain no secrets", () => {
    const rootDir = process.cwd();
    const agentMd = fs.readFileSync(path.join(rootDir, "AGENT.md"), "utf8");
    const agentsMd = fs.readFileSync(path.join(rootDir, "AGENTS.md"), "utf8");

    expect(agentsMd).toContain("AGENT.md");
    expect(agentMd).toContain("/api/v1/stage2");
    expect(agentMd).toContain("/api/v1/stage2/assets");
    expect(agentMd).toContain("/api/v1/agents/me/onboarding");
    expect(agentMd).toContain("/api/v1/agents/me/docs");
    expect(agentMd).toContain("approved_content_for_preparation");
    expect(agentMd).toContain("batch_preparation_summary");
    expect(agentMd).toContain("canonical_assets");
    expect(agentMd).toContain("CLOUDINARY_CLOUD_NAME");
    expect(agentMd).not.toContain("eyJhbGciOiJIUzI1NiIs"); // No real JWT secrets
  });
});
