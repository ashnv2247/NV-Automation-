import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  countRequestedDeliverables,
  createCampaignSchema,
  formatSydneyDate,
  isApprovedCurrentVersion,
  isRunPlanApproved,
  isSafeHttpsUrl,
  isValidDeliverableTransition,
  isValidRunTransition,
  mediaItemSchema,
  newsletterSubmissionSchema,
  postSubmissionSchema,
  reviewDecisionSchema,
  startCampaignRunSchema
} from "@/types/division-b";
import { hashAgentSecret } from "@/lib/security/crypto";
import { authenticateDivBAgent } from "@/modules/division-b/agent-auth";
import { mapDivisionBDbError } from "@/modules/division-b/errors";
import { ROLE_PERMISSION_MAP } from "@/lib/database/seed-data";

describe("Division B — 6-Table SQL Migration Integrity", () => {
  const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
  const sql0014 = fs.readFileSync(path.join(migrationsDir, "0014_division_b_schema.sql"), "utf8");
  const sql0015 = fs.readFileSync(path.join(migrationsDir, "0015_division_b_rpcs.sql"), "utf8");
  const sql0016 = fs.readFileSync(path.join(migrationsDir, "0016_division_b_rls_and_views.sql"), "utf8");

  it("creates exactly 6 tables, all inside social_media schema", () => {
    const matches = [...sql0014.matchAll(/create table if not exists\s+([a-z_]+\.[a-z_]+)/gi)].map((m) => m[1]);
    expect(matches).toEqual([
      "social_media.campaigns",
      "social_media.campaign_runs",
      "social_media.posts",
      "social_media.newsletters",
      "social_media.employees",
      "social_media.activity_logs"
    ]);
  });

  it("never references nonexistent public.business_profiles", () => {
    expect(sql0014 + sql0015 + sql0016).not.toContain("business_profiles");
  });

  it("enables RLS on all 6 tables and revokes anon access", () => {
    const rlsMatches = [...sql0016.matchAll(/alter table\s+([a-z_]+\.[a-z_]+)\s+enable row level security/gi)].map((m) => m[1]);
    expect(rlsMatches).toHaveLength(6);
    expect(sql0016).toMatch(/revoke all on schema social_media from public, anon/i);
  });

  it("restricts human approval RPC execute grants to authenticated (not anon/service_role)", () => {
    const grantBlock = sql0016.match(/grant execute on function[^;]*review_campaign_plan[^;]*;/i)?.[0] ?? "";
    expect(grantBlock).toContain("to authenticated;");
    expect(grantBlock).not.toContain("service_role");
    expect(grantBlock).not.toContain("anon");
  });

  it("uses security_invoker on v_eligible_sources and checks status='approved' AND is_published=true", () => {
    expect(sql0016).toContain("with (security_invoker = true)");
    expect(sql0016).toContain("e.status = 'approved'");
    expect(sql0016).toContain("e.is_published = true");
    expect(sql0016).toContain("b.status = 'approved'");
    expect(sql0016).toContain("b.is_published = true");
    expect(sql0016).toContain("o.status = 'approved'");
    expect(sql0016).toContain("o.is_published = true");
  });
});

describe("Division B — State Machines & Approval Invariants", () => {
  it("enforces permitted campaign run transitions", () => {
    expect(isValidRunTransition("pending_planning", "planning")).toBe(true);
    expect(isValidRunTransition("planning", "pending_plan_review")).toBe(true);
    expect(isValidRunTransition("pending_plan_review", "creating_content")).toBe(true);
    expect(isValidRunTransition("pending_planning", "completed")).toBe(false);
    expect(isValidRunTransition("insufficient_content", "creating_content")).toBe(false);
    expect(isValidRunTransition("cancelled", "planning")).toBe(false);
  });

  it("enforces permitted post/newsletter transitions", () => {
    expect(isValidDeliverableTransition("pending", "preparing")).toBe(true);
    expect(isValidDeliverableTransition("preparing", "pending_review")).toBe(true);
    expect(isValidDeliverableTransition("pending_review", "approved")).toBe(true);
    expect(isValidDeliverableTransition("pending_review", "needs_revision")).toBe(true);
    expect(isValidDeliverableTransition("pending", "published")).toBe(false);
    expect(isValidDeliverableTransition("pending", "approved")).toBe(false);
    expect(isValidDeliverableTransition("published", "needs_revision")).toBe(false);
  });

  it("validates version-bound approval invariants", () => {
    expect(isApprovedCurrentVersion({ status: "approved", version: 2, approved_version: 2 })).toBe(true);
    expect(isApprovedCurrentVersion({ status: "approved", version: 3, approved_version: 2 })).toBe(false);
    expect(isApprovedCurrentVersion({ status: "pending_review", version: 2, approved_version: 2 })).toBe(false);
    expect(isRunPlanApproved({ status: "creating_content", plan_version: 1, approved_plan_version: 1 })).toBe(true);
    expect(isRunPlanApproved({ status: "creating_content", plan_version: 2, approved_plan_version: 1 })).toBe(false);
  });
});

describe("Division B — Validation Schemas & Helpers", () => {
  it("validates campaign creation and counts requested deliverables", () => {
    const parsed = createCampaignSchema.parse({
      name: "Weekly Eastern Suburbs Guide",
      campaign_type: "social",
      platforms: ["facebook", "instagram"],
      requirements: { event_posts: 3, business_posts: 2, offer_posts: 1, suburbs: ["Coogee", "Maroubra"] },
      status: "draft"
    });
    expect(countRequestedDeliverables(parsed.campaign_type, parsed.requirements)).toBe(6);
    expect(countRequestedDeliverables("newsletter", { newsletter_editions: 2 })).toBe(2);
    expect(countRequestedDeliverables("newsletter", {})).toBe(1);
  });

  it("rejects inverted coverage dates", () => {
    const res = startCampaignRunSchema.safeParse({
      coverage_start: "2027-02-10",
      coverage_end: "2027-02-05"
    });
    expect(res.success).toBe(false);
  });

  it("requires feedback when requesting changes", () => {
    expect(
      reviewDecisionSchema.safeParse({ expected_version: 1, decision: "changes_requested", feedback: "   " }).success
    ).toBe(false);
    expect(
      reviewDecisionSchema.safeParse({
        expected_version: 1,
        decision: "changes_requested",
        feedback: "Make tone warmer."
      }).success
    ).toBe(true);
    expect(reviewDecisionSchema.safeParse({ expected_version: 1, decision: "approved" }).success).toBe(true);
  });

  it("rejects non-HTTPS media URLs and validates safe HTTPS URLs", () => {
    expect(isSafeHttpsUrl("https://res.cloudinary.com/demo/image/upload/v1/sample.jpg")).toBe(true);
    expect(isSafeHttpsUrl("http://res.cloudinary.com/demo/image/upload/v1/sample.jpg")).toBe(false);
    expect(isSafeHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(
      mediaItemSchema.safeParse({
        public_id: "nv/social/test",
        url: "http://insecure.example.com/a.jpg",
        type: "image",
        position: 1
      }).success
    ).toBe(false);
  });

  it("validates post and newsletter submission payloads", () => {
    expect(
      postSubmissionSchema.safeParse({
        post_id: "11111111-1111-4111-8111-111111111111",
        claim_token: "22222222-2222-4222-8222-222222222222",
        job_code: "B2",
        payload: {
          title: "Coogee Weekend Markets",
          captions: { facebook: { caption: "See you this Sunday!" } },
          media: [],
          hashtags: ["Coogee"]
        }
      }).success
    ).toBe(true);

    expect(
      newsletterSubmissionSchema.safeParse({
        newsletter_id: "11111111-1111-4111-8111-111111111111",
        claim_token: "22222222-2222-4222-8222-222222222222",
        payload: {
          subject: "This Week in the East",
          content: { sections: [{ type: "introduction", heading: "Hello locals", body: "Welcome back." }] },
          media: []
        }
      }).success
    ).toBe(true);
  });

  it("formats dates in Australia/Sydney timezone", () => {
    const formatted = formatSydneyDate("2027-01-01T14:00:00Z"); // 2 Jan 2027 AEDT
    expect(formatted).toContain("2 Jan 2027");
  });
});

describe("Division B — RBAC Permissions & Scoped Agent Auth", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("prevents viewers from mutating campaigns or approving content", () => {
    expect(ROLE_PERMISSION_MAP.viewer).not.toContain("social_campaigns.write");
    expect(ROLE_PERMISSION_MAP.viewer).not.toContain("social_content.review");
    expect(ROLE_PERMISSION_MAP.viewer).not.toContain("social_newsletters.review");
    expect(ROLE_PERMISSION_MAP.reviewer).toContain("social_content.review");
    expect(ROLE_PERMISSION_MAP.reviewer).toContain("social_newsletters.review");
    expect(ROLE_PERMISSION_MAP.reviewer).not.toContain("social_campaigns.write");
    expect(ROLE_PERMISSION_MAP.operations_manager).toContain("social_campaigns.write");
    expect(ROLE_PERMISSION_MAP.super_admin).toContain("social_campaigns.run");
  });

  it("authenticates valid hashed B1 token and blocks wrong job scope", () => {
    const secret = "test-b1-secret-token-value-12345";
    process.env.DIVB_B1_TOKEN_HASH = hashAgentSecret(secret);

    const req = new Request("https://hive.local/api/v1/division-b/runs/claim", {
      headers: { Authorization: `Bearer ${secret}`, "x-execution-id": "exec-42" }
    });

    expect(authenticateDivBAgent(req, ["B1", "B4"])).toEqual({
      job_code: "B1",
      execution_identity: "B1:exec-42"
    });

    expect(() => authenticateDivBAgent(req, ["B2", "B3"])).toThrow(/not authorised/i);
  });

  it("rejects missing or invalid agent tokens", () => {
    const req = new Request("https://hive.local/api/v1/division-b/runs/claim");
    expect(() => authenticateDivBAgent(req)).toThrow(/required/i);
  });

  it("maps PGRST106 and STALE_VERSION database errors cleanly", () => {
    expect(mapDivisionBDbError({ code: "PGRST106", message: "Invalid schema: social_media" }).statusCode).toBe(503);
    expect(mapDivisionBDbError({ code: "40001", message: "STALE_VERSION: Expected v1, got v2" }).statusCode).toBe(409);
    expect(mapDivisionBDbError({ code: "42501", message: "UNAUTHORIZED: Human reviewer required" }).statusCode).toBe(403);
  });
});
