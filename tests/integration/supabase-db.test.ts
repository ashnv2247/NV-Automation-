import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54721";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

describe("Local Docker Supabase PostgreSQL Verification", () => {
  it("verifies seeded workflows (only W01 & W04B), roles, agents, and destination", async () => {
    const { data: workflows, error: wfErr } = await supabase
      .from("workflows")
      .select("workflow_code, enabled")
      .order("workflow_code");
    expect(wfErr).toBeNull();
    expect(workflows).toEqual([
      { workflow_code: "W01", enabled: true },
      { workflow_code: "W04B", enabled: true }
    ]);

    const { data: agents, error: agErr } = await supabase
      .from("agents")
      .select("agent_code, status")
      .order("agent_code");
    expect(agErr).toBeNull();
    expect(agents).toEqual([
      { agent_code: "MUSE-W01", status: "active" },
      { agent_code: "MUSE-W04B", status: "active" }
    ]);

    const { data: dest, error: destErr } = await supabase
      .from("publication_destinations")
      .select("destination_code, enabled")
      .eq("destination_code", "neighbourhood_voice_website")
      .single();
    expect(destErr).toBeNull();
    expect(dest?.enabled).toBe(true);
  });

  it("enforces audit_logs immutability trigger on UPDATE and DELETE", async () => {
    const { data: inserted, error: insErr } = await supabase
      .from("audit_logs")
      .insert({
        actor_type: "system",
        action: "test.immutability_check",
        resource_type: "system",
        metadata: { test: true }
      })
      .select("id")
      .single();
    expect(insErr).toBeNull();
    expect(inserted?.id).toBeDefined();

    const { error: updErr } = await supabase
      .from("audit_logs")
      .update({ action: "tampered" })
      .eq("id", inserted!.id);
    expect(updErr).not.toBeNull();
    expect(updErr?.message).toContain("append-only");

    const { error: delErr } = await supabase
      .from("audit_logs")
      .delete()
      .eq("id", inserted!.id);
    expect(delErr).not.toBeNull();
    expect(delErr?.message).toContain("append-only");
  });

  it("enforces atomic claim_publication_job RPC in PostgreSQL", async () => {
    const itemId = randomUUID();
    const revId = randomUUID();
    const jobId = randomUUID();
    const w04bAgentId = "40000000-0000-0000-0000-000000000002";
    const destId = "50000000-0000-0000-0000-000000000001";

    const { error: itemErr } = await supabase.from("content_items").insert({
      id: itemId,
      content_type: "event",
      review_status: "approved"
    });
    expect(itemErr).toBeNull();

    const { error: revErr } = await supabase.from("content_revisions").insert({
      id: revId,
      content_item_id: itemId,
      revision_number: 1
    });
    expect(revErr).toBeNull();

    await supabase
      .from("content_items")
      .update({ current_revision_id: revId, approved_revision_id: revId })
      .eq("id", itemId);

    const { error: jobErr } = await supabase.from("publication_jobs").insert({
      id: jobId,
      content_item_id: itemId,
      content_revision_id: revId,
      destination_id: destId,
      operation_type: "create",
      status: "queued",
      approval_status: "approved"
    });
    expect(jobErr).toBeNull();

    const [claim1, claim2] = await Promise.all([
      supabase.rpc("claim_publication_job", { p_job_id: jobId, p_agent_id: w04bAgentId, p_lease_seconds: 300 }),
      supabase.rpc("claim_publication_job", { p_job_id: jobId, p_agent_id: w04bAgentId, p_lease_seconds: 300 })
    ]);

    expect(claim1.error).toBeNull();
    expect(claim2.error).toBeNull();
    const claimedCounts = [claim1.data?.length ?? 0, claim2.data?.length ?? 0].sort();
    expect(claimedCounts).toEqual([0, 1]);
  });
});
