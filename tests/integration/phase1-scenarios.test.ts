import { beforeEach, describe, expect, it } from "vitest";
import { getOpsStore } from "@/lib/database/store";
import { clearRateLimitBuckets } from "@/lib/security/rate-limit";
import { createAgentCredential, revokeAgentCredential } from "@/modules/agents/agents.service";
import { GET as getMe } from "@/app/api/v1/agents/me/route";
import { POST as postEvent } from "@/app/api/v1/events/route";
import { POST as postEventRevision } from "@/app/api/v1/events/[id]/revisions/route";
import { POST as postBusiness } from "@/app/api/v1/businesses/route";
import { POST as postOffer } from "@/app/api/v1/offers/route";
import { POST as postDuplicateCheck } from "@/app/api/v1/duplicates/check/route";
import { GET as getPubJobs } from "@/app/api/v1/publications/jobs/route";
import { GET as getPubJobDetail } from "@/app/api/v1/publications/jobs/[id]/route";
import { POST as claimPubJob } from "@/app/api/v1/publications/jobs/[id]/claim/route";
import { POST as completePubJob } from "@/app/api/v1/publications/jobs/[id]/complete/route";
import { POST as failPubJob } from "@/app/api/v1/publications/jobs/[id]/fail/route";
import { POST as postReview } from "@/app/api/ops/reviews/route";
import { POST as postPublishingOps } from "@/app/api/ops/publishing/route";
import { POST as postWorkflowOps } from "@/app/api/ops/workflows/route";
import { POST as postContentOps } from "@/app/api/ops/content/route";
import { simulateNeighbourhoodVoicePublish } from "@/modules/publishing/simulator";
import { AuthenticatedActor } from "@/types/domain";

const ADMIN_ID = "11000000-0000-0000-0000-000000000001";
const REVIEWER_ID = "11000000-0000-0000-0000-000000000003";
const VIEWER_ID = "11000000-0000-0000-0000-000000000004";
const W01_AGENT_ID = "40000000-0000-0000-0000-000000000001";
const W04B_AGENT_ID = "40000000-0000-0000-0000-000000000002";

const adminActor: AuthenticatedActor = {
  type: "human",
  id: ADMIN_ID,
  email: "admin@neighbourhoodvoice.local",
  name: "Claire Vance [Dev Admin]",
  role: "super_admin",
  permissions: ["agents.manage", "workflows.configure"]
};

function makeReq(url: string, method: string, body?: unknown, headers: Record<string, string> = {}) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
}

describe("Phase 1 End-to-End Scenarios", () => {
  let w01Secret = "";
  let w01CredId = "";
  let w04bSecret = "";

  beforeEach(() => {
    getOpsStore().reset();
    clearRateLimitBuckets();
    const c1 = createAgentCredential({ agent_id: W01_AGENT_ID, name: "test-w01" }, adminActor);
    w01Secret = c1.plain_secret;
    w01CredId = c1.credential.id;
    const c2 = createAgentCredential({ agent_id: W04B_AGENT_ID, name: "test-w04b" }, adminActor);
    w04bSecret = c2.plain_secret;
  });

  it("Scenario 1: Event research submission, review approval, and publication eligibility", async () => {
    const res = await postEvent(
      makeReq(
        "http://localhost/api/v1/events",
        "POST",
        {
          title: "Spring Lantern Market",
          event_type: "market",
          starts_at: "2027-03-10T10:00:00+11:00",
          ends_at: "2027-03-10T16:00:00+11:00",
          venue: { name: "Town Square", locality: "Fitzroy" },
          sources: [{ url: "https://example.com/spring-lantern", title: "Official" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      )
    );
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created.data.review_status).toBe("submitted");

    // Approve as reviewer
    const revRes = await postReview(
      makeReq(
        "http://localhost/api/ops/reviews",
        "POST",
        { content_item_id: created.data.id, action: "approve" },
        { "x-operator-id": REVIEWER_ID }
      )
    );
    expect(revRes.status).toBe(200);
    const approved = await revRes.json();
    expect(approved.data.item.review_status).toBe("approved");

    // Approve publication release
    const job = getOpsStore().state.publicationJobs.find((j) => j.content_item_id === created.data.id)!;
    expect(job).toBeDefined();
    await postPublishingOps(
      makeReq(
        "http://localhost/api/ops/publishing",
        "POST",
        { action: "approve_job", job_id: job.id },
        { "x-operator-id": ADMIN_ID }
      )
    );

    const jobsRes = await getPubJobs(
      makeReq("http://localhost/api/v1/publications/jobs", "GET", undefined, {
        authorization: `Bearer ${w04bSecret}`
      })
    );
    const jobsJson = await jobsRes.json();
    expect(jobsJson.data.jobs.some((j: { job: { id: string } }) => j.job.id === job.id)).toBe(true);
  });

  it("Scenario 2 & 3: Business + 2 offers dependency order & W04B simulator lifecycle", async () => {
    const bizRes = await postBusiness(
      makeReq(
        "http://localhost/api/v1/businesses",
        "POST",
        {
          business_name: "Fern & Kettle Cafe",
          category: "hospitality",
          locality: "Carlton",
          sources: [{ url: "https://example.com/fern-kettle" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      )
    );
    const bizId = (await bizRes.json()).data.id;

    const offer1Res = await postOffer(
      makeReq(
        "http://localhost/api/v1/offers",
        "POST",
        {
          business_id: bizId,
          title: "Free Pastry With Coffee",
          offer_type: "bundle-deal",
          expires_at: "2027-06-01T00:00:00Z",
          sources: [{ url: "https://example.com/fern-kettle/offer1" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      )
    );
    const offer2Res = await postOffer(
      makeReq(
        "http://localhost/api/v1/offers",
        "POST",
        {
          business_id: bizId,
          title: "20% Off Weekend Brunch",
          offer_type: "percentage-discount",
          expires_at: "2027-06-01T00:00:00Z",
          sources: [{ url: "https://example.com/fern-kettle/offer2" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      )
    );
    const offer1Id = (await offer1Res.json()).data.id;
    const offer2Id = (await offer2Res.json()).data.id;

    // Approve business and both offers
    for (const cid of [bizId, offer1Id, offer2Id]) {
      await postReview(
        makeReq("http://localhost/api/ops/reviews", "POST", { content_item_id: cid, action: "approve" }, { "x-operator-id": REVIEWER_ID })
      );
    }

    const bizJob = getOpsStore().state.publicationJobs.find((j) => j.content_item_id === bizId)!;
    const offer1Job = getOpsStore().state.publicationJobs.find((j) => j.content_item_id === offer1Id)!;
    expect(offer1Job.blocked_reason).toContain("external_record_id");

    // Approve business job release, claim & complete via simulator
    await postPublishingOps(
      makeReq("http://localhost/api/ops/publishing", "POST", { action: "approve_job", job_id: bizJob.id }, { "x-operator-id": ADMIN_ID })
    );
    const claimRes = await claimPubJob(
      makeReq(`http://localhost/api/v1/publications/jobs/${bizJob.id}/claim`, "POST", undefined, {
        authorization: `Bearer ${w04bSecret}`
      }),
      { params: Promise.resolve({ id: bizJob.id }) }
    );
    expect(claimRes.status).toBe(200);

    const sim = simulateNeighbourhoodVoicePublish(bizJob.id);
    const compRes = await completePubJob(
      makeReq(`http://localhost/api/v1/publications/jobs/${bizJob.id}/complete`, "POST", sim, {
        authorization: `Bearer ${w04bSecret}`
      }),
      { params: Promise.resolve({ id: bizJob.id }) }
    );
    expect(compRes.status).toBe(200);

    // Offer 1 job should now be unblocked automatically!
    const refreshedOfferJob = getOpsStore().state.publicationJobs.find((j) => j.id === offer1Job.id)!;
    expect(refreshedOfferJob.blocked_reason).toBeNull();
  });

  it("Scenario 4: Revisions preserve historical revision when changes are requested", async () => {
    const res = await postEvent(
      makeReq(
        "http://localhost/api/v1/events",
        "POST",
        {
          title: "Community Pottery Night",
          event_type: "workshop",
          starts_at: "2027-04-01T18:00:00+11:00",
          sources: [{ url: "https://example.com/pottery" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      )
    );
    const id = (await res.json()).data.id;

    await postReview(
      makeReq(
        "http://localhost/api/ops/reviews",
        "POST",
        { content_item_id: id, action: "request_changes", feedback: "Add venue address" },
        { "x-operator-id": REVIEWER_ID }
      )
    );

    const revRes = await postEventRevision(
      makeReq(
        `http://localhost/api/v1/events/${id}/revisions`,
        "POST",
        {
          title: "Community Pottery Night (Updated)",
          event_type: "workshop",
          starts_at: "2027-04-01T18:00:00+11:00",
          venue: { name: "Clay Studio", address_line: "45 Chapel St" },
          sources: [{ url: "https://example.com/pottery" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      ),
      { params: Promise.resolve({ id }) }
    );
    expect(revRes.status).toBe(201);
    expect((await revRes.json()).data.revision_number).toBe(2);

    const revisions = getOpsStore().state.revisions.filter((r) => r.content_item_id === id);
    expect(revisions.length).toBe(2);
  });

  it("Scenario 5: Authorization boundaries & revoked credential rejection", async () => {
    // Viewer cannot mutate content
    const viewerCreate = await postContentOps(
      makeReq(
        "http://localhost/api/ops/content",
        "POST",
        { content_type: "event", payload: { title: "Blocked", event_type: "market", starts_at: "2027-01-01T00:00:00Z" } },
        { "x-operator-id": VIEWER_ID }
      )
    );
    expect(viewerCreate.status).toBe(403);

    // Research agent cannot claim publication jobs
    const claimForbidden = await claimPubJob(
      makeReq("http://localhost/api/v1/publications/jobs/70000000-0000-0000-0000-000000000103/claim", "POST", undefined, {
        authorization: `Bearer ${w01Secret}`
      }),
      { params: Promise.resolve({ id: "70000000-0000-0000-0000-000000000103" }) }
    );
    expect(claimForbidden.status).toBe(403);

    // Publishing agent cannot access unapproved publication job
    const unapprovedJob = getOpsStore().state.publicationJobs.find((j) => j.approval_status === "pending")!;
    const unapprovedRes = await getPubJobDetail(
      makeReq(`http://localhost/api/v1/publications/jobs/${unapprovedJob.id}`, "GET", undefined, {
        authorization: `Bearer ${w04bSecret}`
      }),
      { params: Promise.resolve({ id: unapprovedJob.id }) }
    );
    expect(unapprovedRes.status).toBe(403);

    // Revoked credential is rejected
    revokeAgentCredential(w01CredId, adminActor);
    const revokedRes = await getMe(
      makeReq("http://localhost/api/v1/agents/me", "GET", undefined, { authorization: `Bearer ${w01Secret}` })
    );
    expect(revokedRes.status).toBe(401);
  });

  it("Scenario 6: Duplicate detection and idempotent retries", async () => {
    const dupRes = await postDuplicateCheck(
      makeReq(
        "http://localhost/api/v1/duplicates/check",
        "POST",
        { content_type: "business", title: "Cedar & Bean Roasters [Dev]" },
        { authorization: `Bearer ${w01Secret}` }
      )
    );
    const dupJson = await dupRes.json();
    expect(dupJson.data.has_duplicates).toBe(true);

    const payload = {
      title: "Idempotent Jazz Night",
      event_type: "entertainment-event",
      starts_at: "2027-05-01T19:00:00+10:00",
      sources: [{ url: "https://example.com/jazz" }]
    };
    const r1 = await postEvent(
      makeReq("http://localhost/api/v1/events", "POST", payload, {
        authorization: `Bearer ${w01Secret}`,
        "idempotency-key": "idem-jazz-1"
      })
    );
    const r2 = await postEvent(
      makeReq("http://localhost/api/v1/events", "POST", payload, {
        authorization: `Bearer ${w01Secret}`,
        "idempotency-key": "idem-jazz-1"
      })
    );
    const j1 = await r1.json();
    const j2 = await r2.json();
    expect(j1.data.id).toBe(j2.data.id);
  });

  it("Scenario 7 & 8: Failure/ambiguous handling & concurrent claim protection", async () => {
    const readyJobId = "70000000-0000-0000-0000-000000000103"; // Queued approved business
    const [c1, c2] = await Promise.all([
      claimPubJob(
        makeReq(`http://localhost/api/v1/publications/jobs/${readyJobId}/claim`, "POST", undefined, {
          authorization: `Bearer ${w04bSecret}`
        }),
        { params: Promise.resolve({ id: readyJobId }) }
      ),
      claimPubJob(
        makeReq(`http://localhost/api/v1/publications/jobs/${readyJobId}/claim`, "POST", undefined, {
          authorization: `Bearer ${w04bSecret}`
        }),
        { params: Promise.resolve({ id: readyJobId }) }
      )
    ]);
    const statuses = [c1.status, c2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const failRes = await failPubJob(
      makeReq(
        `http://localhost/api/v1/publications/jobs/${readyJobId}/fail`,
        "POST",
        { error_code: "TIMEOUT", error_message: "Gateway timeout after submit", ambiguous: true },
        { authorization: `Bearer ${w04bSecret}` }
      ),
      { params: Promise.resolve({ id: readyJobId }) }
    );
    expect(failRes.status).toBe(200);
    const failJson = await failRes.json();
    expect(failJson.data.job.status).toBe("verification_required");
  });

  it("Scenario 9, 10, 11: Approval policy toggle, expired offer exclusion, and update mapping reuse", async () => {
    // 9: Disable approval for events -> next valid event is policy_auto_approved
    await postWorkflowOps(
      makeReq(
        "http://localhost/api/ops/workflows",
        "POST",
        { action: "update_policy", content_type: "event", approval_required: false },
        { "x-operator-id": ADMIN_ID }
      )
    );
    const autoEvt = await postEvent(
      makeReq(
        "http://localhost/api/v1/events",
        "POST",
        {
          title: "Auto Policy Community Picnic",
          event_type: "community-event",
          starts_at: "2027-07-01T11:00:00+10:00",
          sources: [{ url: "https://example.com/picnic" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      )
    );
    const autoJson = await autoEvt.json();
    expect(autoJson.data.review_status).toBe("approved");

    // 10: Expired offer is excluded from publication queue
    const expOffer = await postOffer(
      makeReq(
        "http://localhost/api/v1/offers",
        "POST",
        {
          business_id: "60000000-0000-0000-0000-000000000101",
          title: "Expired Winter Deal",
          offer_type: "percentage-discount",
          expires_at: "2020-01-01T00:00:00Z",
          sources: [{ url: "https://example.com/expired" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      )
    );
    const expOfferId = (await expOffer.json()).data.id;
    await postReview(
      makeReq("http://localhost/api/ops/reviews", "POST", { content_item_id: expOfferId, action: "approve" }, { "x-operator-id": REVIEWER_ID })
    );
    expect(getOpsStore().state.publicationJobs.some((j) => j.content_item_id === expOfferId)).toBe(false);

    // 11: Existing published event receives revision 2 -> update job reuses external_record_id
    const publishedEventId = "60000000-0000-0000-0000-000000000201";
    await postEventRevision(
      makeReq(
        `http://localhost/api/v1/events/${publishedEventId}/revisions`,
        "POST",
        {
          title: "Fitzroy Twilight Makers Market [Updated]",
          event_type: "market",
          starts_at: "2027-08-01T16:00:00+10:00",
          sources: [{ url: "https://example.com/fitzroy-market" }]
        },
        { authorization: `Bearer ${w01Secret}` }
      ),
      { params: Promise.resolve({ id: publishedEventId }) }
    );
    const updateJob = getOpsStore().state.publicationJobs.find((j) => j.content_item_id === publishedEventId && j.operation_type === "update")!;
    expect(updateJob).toBeDefined();
  });
});
