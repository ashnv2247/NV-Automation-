import { getSocialMediaAdmin } from "@/lib/database/supabase-server";
import { getSocialMediaUserClient } from "@/lib/database/supabase-user";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { mapDivisionBDbError } from "./errors";
import type {
  CampaignPlatform,
  CampaignRequirements,
  CampaignRunStatus,
  CampaignStatus,
  CampaignType,
  DivBActivityLogRecord,
  DivBCampaignRecord,
  DivBCampaignRunRecord,
  DivBEligibleSourceRecord,
  DivBEmployeeRecord,
  DivBJobCode,
  DivBNewsletterRecord,
  DivBPostRecord,
  DivBSourceType
} from "@/types/division-b";

export interface DivBOverviewData {
  counts: {
    active_campaigns: number;
    plans_awaiting_review: number;
    insufficient_content_runs: number;
    posts_awaiting_review: number;
    newsletters_awaiting_review: number;
    revisions_requested: number;
    failed_items: number;
  };
  pending_plans: Array<DivBCampaignRunRecord & { campaign_name: string }>;
  employees: Array<DivBEmployeeRecord & { latest_activity: DivBActivityLogRecord | null; failed_count: number }>;
  recent_activity: DivBActivityLogRecord[];
}

export async function getDivisionBOverview(): Promise<DivBOverviewData> {
  const db = getSocialMediaAdmin();
  const [campaignsRes, runsRes, postsRes, nlRes, empRes, actRes] = await Promise.all([
    db.from("campaigns").select("id, name, status"),
    db.from("campaign_runs").select("*").order("updated_at", { ascending: false }).limit(200),
    db.from("posts").select("id, status, campaign_run_id"),
    db.from("newsletters").select("id, status, campaign_run_id"),
    db.from("employees").select("*").order("name", { ascending: true }),
    db.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(100)
  ]);

  if (campaignsRes.error) throw mapDivisionBDbError(campaignsRes.error);
  if (runsRes.error) throw mapDivisionBDbError(runsRes.error);
  if (postsRes.error) throw mapDivisionBDbError(postsRes.error);
  if (nlRes.error) throw mapDivisionBDbError(nlRes.error);
  if (empRes.error) throw mapDivisionBDbError(empRes.error);
  if (actRes.error) throw mapDivisionBDbError(actRes.error);

  const campaigns = campaignsRes.data ?? [];
  const runs = (runsRes.data ?? []) as DivBCampaignRunRecord[];
  const posts = postsRes.data ?? [];
  const newsletters = nlRes.data ?? [];
  const employees = (empRes.data ?? []) as DivBEmployeeRecord[];
  const activity = (actRes.data ?? []) as DivBActivityLogRecord[];

  const campaignNameMap = new Map(campaigns.map((c) => [String(c.id), String(c.name)]));

  const pendingPlans = runs
    .filter((r) => r.status === "pending_plan_review" || r.status === "insufficient_content")
    .map((r) => ({
      ...r,
      campaign_name: campaignNameMap.get(r.campaign_id) ?? r.campaign_snapshot?.name ?? "Campaign"
    }));

  const employeeStats = employees.map((emp) => {
    const empLogs = activity.filter(
      (a) => a.employee_id === emp.id || (a.job_code && emp.assigned_jobs.includes(a.job_code))
    );
    return {
      ...emp,
      latest_activity: empLogs[0] ?? null,
      failed_count: empLogs.filter((a) => a.status === "failed").length
    };
  });

  return {
    counts: {
      active_campaigns: campaigns.filter((c) => c.status === "active").length,
      plans_awaiting_review: runs.filter((r) => r.status === "pending_plan_review").length,
      insufficient_content_runs: runs.filter((r) => r.status === "insufficient_content").length,
      posts_awaiting_review: posts.filter((p) => p.status === "pending_review").length,
      newsletters_awaiting_review: newsletters.filter((n) => n.status === "pending_review").length,
      revisions_requested:
        runs.filter((r) => r.status === "plan_needs_revision").length +
        posts.filter((p) => p.status === "needs_revision").length +
        newsletters.filter((n) => n.status === "needs_revision").length,
      failed_items:
        runs.filter((r) => r.status === "failed").length +
        posts.filter((p) => p.status === "failed").length +
        newsletters.filter((n) => n.status === "failed").length
    },
    pending_plans: pendingPlans,
    employees: employeeStats,
    recent_activity: activity.slice(0, 20)
  };
}

// ============================================================================
// Campaigns CRUD & Run Initialization
// ============================================================================

export async function listCampaigns(filters?: { status?: string; campaignType?: string; search?: string }) {
  const db = getSocialMediaAdmin();
  let query = db.from("campaigns").select("*").order("updated_at", { ascending: false });
  if (filters?.status && filters.status !== "all") query = query.eq("status", filters.status);
  if (filters?.campaignType && filters.campaignType !== "all") query = query.eq("campaign_type", filters.campaignType);

  const [campRes, runsRes] = await Promise.all([
    query,
    db.from("campaign_runs").select("id, campaign_id, status, coverage_start, coverage_end, created_at").order("created_at", { ascending: false })
  ]);

  if (campRes.error) throw mapDivisionBDbError(campRes.error);
  if (runsRes.error) throw mapDivisionBDbError(runsRes.error);

  const runsByCamp = new Map<string, Array<{ id: string; status: CampaignRunStatus; coverage_start: string; coverage_end: string; created_at: string }>>();
  for (const r of runsRes.data ?? []) {
    const cid = String(r.campaign_id);
    const list = runsByCamp.get(cid) ?? [];
    list.push({
      id: String(r.id),
      status: r.status as CampaignRunStatus,
      coverage_start: String(r.coverage_start),
      coverage_end: String(r.coverage_end),
      created_at: String(r.created_at)
    });
    runsByCamp.set(cid, list);
  }

  let campaigns = ((campRes.data ?? []) as DivBCampaignRecord[]).map((c) => {
    const campRuns = runsByCamp.get(c.id) ?? [];
    return {
      ...c,
      run_count: campRuns.length,
      latest_run: campRuns[0] ?? null,
      pending_review_runs: campRuns.filter((r) => r.status === "pending_plan_review" || r.status === "pending_content_review").length
    };
  });

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    campaigns = campaigns.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.description ?? "").toLowerCase().includes(q)
    );
  }

  return campaigns;
}

export async function getCampaignDetail(campaignId: string) {
  const db = getSocialMediaAdmin();
  const [campRes, runsRes] = await Promise.all([
    db.from("campaigns").select("*").eq("id", campaignId).maybeSingle(),
    db.from("campaign_runs").select("*").eq("campaign_id", campaignId).order("created_at", { ascending: false })
  ]);
  if (campRes.error) throw mapDivisionBDbError(campRes.error);
  if (runsRes.error) throw mapDivisionBDbError(runsRes.error);
  if (!campRes.data) throw new NotFoundError("Campaign not found.");

  return {
    campaign: campRes.data as DivBCampaignRecord,
    runs: (runsRes.data ?? []) as DivBCampaignRunRecord[]
  };
}

export async function createCampaign(input: {
  name: string;
  description?: string | null;
  campaign_type: CampaignType;
  requirements: CampaignRequirements;
  platforms: CampaignPlatform[];
  instructions?: string | null;
  status: "draft" | "active";
  created_by: string;
}) {
  const db = getSocialMediaAdmin();
  const { data, error } = await db
    .from("campaigns")
    .insert({
      name: input.name,
      description: input.description ?? null,
      campaign_type: input.campaign_type,
      requirements: input.requirements,
      platforms: input.platforms,
      instructions: input.instructions ?? null,
      status: input.status,
      created_by: input.created_by
    })
    .select("*")
    .single();
  if (error) throw mapDivisionBDbError(error);

  await db.from("activity_logs").insert({
    actor_type: "human",
    actor_id: input.created_by,
    action: "campaign_created",
    entity_type: "campaign",
    entity_id: data.id,
    status: "succeeded",
    details: { name: data.name, campaign_type: data.campaign_type }
  });

  return data as DivBCampaignRecord;
}

export async function updateCampaign(
  campaignId: string,
  patch: Partial<{
    name: string;
    description: string | null;
    requirements: CampaignRequirements;
    platforms: CampaignPlatform[];
    instructions: string | null;
    status: CampaignStatus;
  }>,
  actorId: string
) {
  const db = getSocialMediaAdmin();
  const { data, error } = await db
    .from("campaigns")
    .update(patch)
    .eq("id", campaignId)
    .select("*")
    .single();
  if (error) throw mapDivisionBDbError(error);

  await db.from("activity_logs").insert({
    actor_type: "human",
    actor_id: actorId,
    action: "campaign_updated",
    entity_type: "campaign",
    entity_id: campaignId,
    status: "succeeded",
    details: { updated_fields: Object.keys(patch) }
  });

  return data as DivBCampaignRecord;
}

export async function duplicateCampaign(campaignId: string, actorId: string) {
  const { campaign } = await getCampaignDetail(campaignId);
  return createCampaign({
    name: `${campaign.name} (Copy)`,
    description: campaign.description,
    campaign_type: campaign.campaign_type,
    requirements: campaign.requirements,
    platforms: campaign.platforms,
    instructions: campaign.instructions,
    status: "draft",
    created_by: actorId
  });
}

export async function startCampaignRun(input: {
  campaignId: string;
  coverage_start: string;
  coverage_end: string;
  actorId: string;
}) {
  const db = getSocialMediaAdmin();
  const { data: camp, error: campErr } = await db
    .from("campaigns")
    .select("*")
    .eq("id", input.campaignId)
    .maybeSingle();

  if (campErr) throw mapDivisionBDbError(campErr);
  if (!camp) throw new NotFoundError("Campaign not found.");
  if (camp.status !== "active") {
    throw new ValidationError("Only active campaigns can start a new run.");
  }

  const snapshot = {
    name: camp.name,
    description: camp.description,
    campaign_type: camp.campaign_type,
    requirements: camp.requirements,
    platforms: camp.platforms,
    instructions: camp.instructions
  };

  const { data: run, error } = await db
    .from("campaign_runs")
    .insert({
      campaign_id: camp.id,
      campaign_snapshot: snapshot,
      coverage_start: input.coverage_start,
      coverage_end: input.coverage_end,
      status: "pending_planning",
      plan_version: 0
    })
    .select("*")
    .single();
  if (error) throw mapDivisionBDbError(error);

  await db.from("activity_logs").insert({
    campaign_run_id: run.id,
    actor_type: "human",
    actor_id: input.actorId,
    action: "run_started",
    entity_type: "campaign_run",
    entity_id: run.id,
    entity_version: 0,
    status: "succeeded",
    details: {
      campaign_id: camp.id,
      coverage_start: input.coverage_start,
      coverage_end: input.coverage_end
    }
  });

  return run as DivBCampaignRunRecord;
}

// ============================================================================
// Campaign Runs & Plan Review
// ============================================================================

export async function getCampaignRunDetail(runId: string) {
  const db = getSocialMediaAdmin();
  const [runRes, postsRes, nlRes, actRes] = await Promise.all([
    db.from("campaign_runs").select("*").eq("id", runId).maybeSingle(),
    db.from("posts").select("*").eq("campaign_run_id", runId).order("created_at", { ascending: true }),
    db.from("newsletters").select("*").eq("campaign_run_id", runId).order("created_at", { ascending: true }),
    db.from("activity_logs").select("*").eq("campaign_run_id", runId).order("created_at", { ascending: false }).limit(150)
  ]);

  if (runRes.error) throw mapDivisionBDbError(runRes.error);
  if (postsRes.error) throw mapDivisionBDbError(postsRes.error);
  if (nlRes.error) throw mapDivisionBDbError(nlRes.error);
  if (actRes.error) throw mapDivisionBDbError(actRes.error);
  if (!runRes.data) throw new NotFoundError("Campaign run not found.");

  return {
    run: runRes.data as DivBCampaignRunRecord,
    posts: (postsRes.data ?? []) as DivBPostRecord[],
    newsletters: (nlRes.data ?? []) as DivBNewsletterRecord[],
    activity: (actRes.data ?? []) as DivBActivityLogRecord[]
  };
}

/**
 * Human-only plan approval using the operator's authenticated Supabase JWT
 * so Postgres verifies auth.uid() -> public.profiles inside the RPC.
 */
export async function reviewCampaignPlanAsHuman(input: {
  runId: string;
  expectedPlanVersion: number;
  decision: "approved" | "changes_requested";
  feedback?: string | null;
  idempotencyKey?: string;
}) {
  const userDb = await getSocialMediaUserClient();
  const { data, error } = await userDb.rpc("review_campaign_plan", {
    p_run_id: input.runId,
    p_expected_plan_version: input.expectedPlanVersion,
    p_decision: input.decision,
    p_feedback: input.feedback ?? null,
    p_idempotency_key: input.idempotencyKey ?? null
  });
  if (error) throw mapDivisionBDbError(error);
  return data as DivBCampaignRunRecord;
}

export async function cancelCampaignRunAsHuman(input: {
  runId: string;
  reason?: string | null;
  idempotencyKey?: string;
}) {
  const userDb = await getSocialMediaUserClient();
  const { data, error } = await userDb.rpc("cancel_campaign_run", {
    p_run_id: input.runId,
    p_reason: input.reason ?? null,
    p_idempotency_key: input.idempotencyKey ?? null
  });
  if (error) throw mapDivisionBDbError(error);
  return data as DivBCampaignRunRecord;
}

export async function retryFailedRunAsHuman(runId: string, actorId: string) {
  const db = getSocialMediaAdmin();
  const { data: run, error: fetchErr } = await db
    .from("campaign_runs")
    .select("*")
    .eq("id", runId)
    .maybeSingle();
  if (fetchErr) throw mapDivisionBDbError(fetchErr);
  if (!run) throw new NotFoundError("Campaign run not found.");
  if (run.status !== "failed") {
    throw new ValidationError("Only failed campaign runs can be retried.");
  }

  const nextStatus: CampaignRunStatus =
    run.approved_plan_version && run.approved_plan_version === run.plan_version
      ? "creating_content"
      : run.plan_version > 0
        ? "plan_needs_revision"
        : "pending_planning";

  const { data: updated, error } = await db
    .from("campaign_runs")
    .update({
      status: nextStatus,
      attempt_count: 0,
      next_retry_at: null,
      claimed_by: null,
      claim_token: null,
      lease_expires_at: null,
      error_message: null,
      ...(nextStatus === "plan_needs_revision" && !run.review_feedback
        ? { review_feedback: "Manual retry requested by operator after failure." }
        : {})
    })
    .eq("id", runId)
    .select("*")
    .single();
  if (error) throw mapDivisionBDbError(error);

  await db.from("activity_logs").insert({
    campaign_run_id: runId,
    actor_type: "human",
    actor_id: actorId,
    action: "run_retry_requested",
    entity_type: "campaign_run",
    entity_id: runId,
    entity_version: run.plan_version,
    status: "info",
    details: { next_status: nextStatus }
  });

  return updated as DivBCampaignRunRecord;
}

// ============================================================================
// Posts (Content Studio) & Newsletters
// ============================================================================

export async function listPosts(filters?: { runId?: string; status?: string; platform?: string }) {
  const db = getSocialMediaAdmin();
  let query = db.from("posts").select("*").order("updated_at", { ascending: false }).limit(200);
  if (filters?.runId) query = query.eq("campaign_run_id", filters.runId);
  if (filters?.status && filters.status !== "all") query = query.eq("status", filters.status);

  const [postsRes, runsRes] = await Promise.all([
    query,
    db.from("campaign_runs").select("id, campaign_id, campaign_snapshot, coverage_start, coverage_end")
  ]);
  if (postsRes.error) throw mapDivisionBDbError(postsRes.error);
  if (runsRes.error) throw mapDivisionBDbError(runsRes.error);

  const runMap = new Map((runsRes.data ?? []).map((r) => [String(r.id), r]));

  let items = ((postsRes.data ?? []) as DivBPostRecord[]).map((p) => {
    const run = runMap.get(p.campaign_run_id);
    return {
      ...p,
      campaign_id: run ? String(run.campaign_id) : null,
      campaign_name: run?.campaign_snapshot?.name ?? "Campaign",
      coverage_start: run?.coverage_start ?? null,
      coverage_end: run?.coverage_end ?? null
    };
  });

  if (filters?.platform && filters.platform !== "all") {
    items = items.filter((p) => {
      const key = filters.platform as "facebook" | "instagram";
      return Boolean(p.captions?.[key]);
    });
  }

  return items;
}

export async function getPostDetail(postId: string) {
  const db = getSocialMediaAdmin();
  const [postRes, actRes] = await Promise.all([
    db.from("posts").select("*").eq("id", postId).maybeSingle(),
    db
      .from("activity_logs")
      .select("*")
      .eq("entity_type", "post")
      .eq("entity_id", postId)
      .order("created_at", { ascending: false })
      .limit(100)
  ]);
  if (postRes.error) throw mapDivisionBDbError(postRes.error);
  if (actRes.error) throw mapDivisionBDbError(actRes.error);
  if (!postRes.data) throw new NotFoundError("Post not found.");

  const post = postRes.data as DivBPostRecord;
  const { data: run } = await db
    .from("campaign_runs")
    .select("id, campaign_id, campaign_snapshot, status, coverage_start, coverage_end, plan_version")
    .eq("id", post.campaign_run_id)
    .maybeSingle();

  const history = ((actRes.data ?? []) as DivBActivityLogRecord[]).filter(
    (a) => a.details && typeof a.details.previous_snapshot === "object" && a.details.previous_snapshot !== null
  );

  return {
    post,
    run,
    activity: (actRes.data ?? []) as DivBActivityLogRecord[],
    previous_snapshots: history
  };
}

export async function reviewPostAsHuman(input: {
  postId: string;
  expectedVersion: number;
  decision: "approved" | "changes_requested";
  feedback?: string | null;
  idempotencyKey?: string;
}) {
  const userDb = await getSocialMediaUserClient();
  const { data, error } = await userDb.rpc("review_post", {
    p_post_id: input.postId,
    p_expected_version: input.expectedVersion,
    p_decision: input.decision,
    p_feedback: input.feedback ?? null,
    p_idempotency_key: input.idempotencyKey ?? null
  });
  if (error) throw mapDivisionBDbError(error);
  return data as DivBPostRecord;
}

export async function listNewsletters(filters?: { runId?: string; status?: string }) {
  const db = getSocialMediaAdmin();
  let query = db.from("newsletters").select("*").order("updated_at", { ascending: false }).limit(200);
  if (filters?.runId) query = query.eq("campaign_run_id", filters.runId);
  if (filters?.status && filters.status !== "all") query = query.eq("status", filters.status);

  const [nlRes, runsRes] = await Promise.all([
    query,
    db.from("campaign_runs").select("id, campaign_id, campaign_snapshot, coverage_start, coverage_end")
  ]);
  if (nlRes.error) throw mapDivisionBDbError(nlRes.error);
  if (runsRes.error) throw mapDivisionBDbError(runsRes.error);

  const runMap = new Map((runsRes.data ?? []).map((r) => [String(r.id), r]));
  return ((nlRes.data ?? []) as DivBNewsletterRecord[]).map((n) => {
    const run = runMap.get(n.campaign_run_id);
    return {
      ...n,
      campaign_id: run ? String(run.campaign_id) : null,
      campaign_name: run?.campaign_snapshot?.name ?? "Newsletter Campaign",
      coverage_start: run?.coverage_start ?? null,
      coverage_end: run?.coverage_end ?? null
    };
  });
}

export async function getNewsletterDetail(newsletterId: string) {
  const db = getSocialMediaAdmin();
  const [nlRes, actRes] = await Promise.all([
    db.from("newsletters").select("*").eq("id", newsletterId).maybeSingle(),
    db
      .from("activity_logs")
      .select("*")
      .eq("entity_type", "newsletter")
      .eq("entity_id", newsletterId)
      .order("created_at", { ascending: false })
      .limit(100)
  ]);
  if (nlRes.error) throw mapDivisionBDbError(nlRes.error);
  if (actRes.error) throw mapDivisionBDbError(actRes.error);
  if (!nlRes.data) throw new NotFoundError("Newsletter not found.");

  const newsletter = nlRes.data as DivBNewsletterRecord;
  const { data: run } = await db
    .from("campaign_runs")
    .select("id, campaign_id, campaign_snapshot, status, coverage_start, coverage_end, plan, plan_version")
    .eq("id", newsletter.campaign_run_id)
    .maybeSingle();

  const history = ((actRes.data ?? []) as DivBActivityLogRecord[]).filter(
    (a) => a.details && typeof a.details.previous_snapshot === "object" && a.details.previous_snapshot !== null
  );

  return {
    newsletter,
    run,
    activity: (actRes.data ?? []) as DivBActivityLogRecord[],
    previous_snapshots: history
  };
}

export async function reviewNewsletterAsHuman(input: {
  newsletterId: string;
  expectedVersion: number;
  decision: "approved" | "changes_requested";
  feedback?: string | null;
  idempotencyKey?: string;
}) {
  const userDb = await getSocialMediaUserClient();
  const { data, error } = await userDb.rpc("review_newsletter", {
    p_newsletter_id: input.newsletterId,
    p_expected_version: input.expectedVersion,
    p_decision: input.decision,
    p_feedback: input.feedback ?? null,
    p_idempotency_key: input.idempotencyKey ?? null
  });
  if (error) throw mapDivisionBDbError(error);
  return data as DivBNewsletterRecord;
}

// ============================================================================
// Employees, Activity Logs, Calendar, Pending Reviews & Eligible Sources
// ============================================================================

export async function listEmployees() {
  const db = getSocialMediaAdmin();
  const [empRes, actRes] = await Promise.all([
    db.from("employees").select("*").order("name", { ascending: true }),
    db.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(200)
  ]);
  if (empRes.error) throw mapDivisionBDbError(empRes.error);
  if (actRes.error) throw mapDivisionBDbError(actRes.error);

  const activity = (actRes.data ?? []) as DivBActivityLogRecord[];
  return ((empRes.data ?? []) as DivBEmployeeRecord[]).map((emp) => {
    const logs = activity.filter(
      (a) => a.employee_id === emp.id || (a.job_code && emp.assigned_jobs.includes(a.job_code))
    );
    return {
      ...emp,
      total_recent_logs: logs.length,
      failed_recent_logs: logs.filter((a) => a.status === "failed").length,
      latest_activity: logs[0] ?? null
    };
  });
}

export async function listActivityLogs(filters?: {
  employeeId?: string;
  campaignRunId?: string;
  jobCode?: string;
  action?: string;
  status?: string;
  limit?: number;
}) {
  const db = getSocialMediaAdmin();
  const limit = Math.min(Math.max(filters?.limit ?? 100, 1), 300);
  let query = db.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(limit);

  if (filters?.employeeId && filters.employeeId !== "all") query = query.eq("employee_id", filters.employeeId);
  if (filters?.campaignRunId && filters.campaignRunId !== "all") query = query.eq("campaign_run_id", filters.campaignRunId);
  if (filters?.jobCode && filters.jobCode !== "all") query = query.eq("job_code", filters.jobCode);
  if (filters?.action && filters.action !== "all") query = query.eq("action", filters.action);
  if (filters?.status && filters.status !== "all") query = query.eq("status", filters.status);

  const { data, error } = await query;
  if (error) throw mapDivisionBDbError(error);
  return (data ?? []) as DivBActivityLogRecord[];
}

export async function listCalendarEntries(filters?: { status?: string; platform?: string }) {
  const [posts, newsletters] = await Promise.all([
    listPosts({ status: filters?.status, platform: filters?.platform }),
    filters?.platform && filters.platform !== "all" && filters.platform !== "newsletter"
      ? Promise.resolve([])
      : listNewsletters({ status: filters?.status })
  ]);

  return {
    posts,
    newsletters
  };
}

export async function listPendingDivisionBReviews() {
  const db = getSocialMediaAdmin();
  const [runsRes, postsRes, nlRes] = await Promise.all([
    db.from("campaign_runs").select("*").in("status", ["pending_plan_review", "insufficient_content"]).order("updated_at", { ascending: true }),
    db.from("posts").select("*").eq("status", "pending_review").order("updated_at", { ascending: true }),
    db.from("newsletters").select("*").eq("status", "pending_review").order("updated_at", { ascending: true })
  ]);
  if (runsRes.error) throw mapDivisionBDbError(runsRes.error);
  if (postsRes.error) throw mapDivisionBDbError(postsRes.error);
  if (nlRes.error) throw mapDivisionBDbError(nlRes.error);

  const runs = (runsRes.data ?? []) as DivBCampaignRunRecord[];
  const posts = (postsRes.data ?? []) as DivBPostRecord[];
  const newsletters = (nlRes.data ?? []) as DivBNewsletterRecord[];

  // Fetch campaign names for any run referenced by posts/newsletters
  const neededRunIds = Array.from(
    new Set([
      ...posts.map((p) => p.campaign_run_id),
      ...newsletters.map((n) => n.campaign_run_id)
    ])
  );
  const runLookup = new Map(runs.map((r) => [r.id, r]));
  if (neededRunIds.length > 0) {
    const { data: extraRuns } = await db
      .from("campaign_runs")
      .select("id, campaign_id, campaign_snapshot, coverage_start, coverage_end, status, plan_version")
      .in("id", neededRunIds);
    for (const r of extraRuns ?? []) {
      if (!runLookup.has(String(r.id))) {
        runLookup.set(String(r.id), r as DivBCampaignRunRecord);
      }
    }
  }

  return {
    total_pending: runs.length + posts.length + newsletters.length,
    plans: runs.map((r) => ({
      id: r.id,
      campaign_id: r.campaign_id,
      campaign_name: r.campaign_snapshot?.name ?? "Campaign",
      campaign_type: r.campaign_snapshot?.campaign_type ?? "social",
      status: r.status,
      version: r.plan_version,
      coverage_start: r.coverage_start,
      coverage_end: r.coverage_end,
      updated_at: r.updated_at,
      href: `/division-b/campaigns/${r.campaign_id}/runs/${r.id}`
    })),
    posts: posts.map((p) => {
      const r = runLookup.get(p.campaign_run_id);
      return {
        id: p.id,
        campaign_run_id: p.campaign_run_id,
        campaign_name: r?.campaign_snapshot?.name ?? "Social Campaign",
        title: p.title ?? p.deliverable_key,
        content_type: p.content_type,
        version: p.version,
        updated_at: p.updated_at,
        href: `/division-b/content-studio/${p.id}`
      };
    }),
    newsletters: newsletters.map((n) => {
      const r = runLookup.get(n.campaign_run_id);
      return {
        id: n.id,
        campaign_run_id: n.campaign_run_id,
        campaign_name: r?.campaign_snapshot?.name ?? "Newsletter Campaign",
        title: n.subject ?? n.deliverable_key,
        version: n.version,
        updated_at: n.updated_at,
        href: `/division-b/newsletters/${n.id}`
      };
    })
  };
}

export async function listEligibleSources(filters?: {
  sourceType?: DivBSourceType;
  suburb?: string;
  limit?: number;
}) {
  const db = getSocialMediaAdmin();
  let query = db
    .from("v_eligible_sources")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(Math.min(Math.max(filters?.limit ?? 100, 1), 250));

  if (filters?.sourceType) query = query.eq("source_type", filters.sourceType);
  if (filters?.suburb?.trim()) query = query.ilike("suburb", `%${filters.suburb.trim()}%`);

  const { data, error } = await query;
  if (error) throw mapDivisionBDbError(error);
  return (data ?? []) as DivBEligibleSourceRecord[];
}

// ============================================================================
// Agent Execution Operations (B1–B5 via /api/v1/division-b/*)
// ============================================================================

export async function agentClaimCampaignRun(jobCode: "B1" | "B4", claimedBy: string, leaseSeconds = 900) {
  const db = getSocialMediaAdmin();
  const { data, error } = await db.rpc("claim_campaign_run", {
    p_job_code: jobCode,
    p_claimed_by: claimedBy,
    p_lease_seconds: leaseSeconds
  });
  if (error) throw mapDivisionBDbError(error);
  const rows = (Array.isArray(data) ? data : data ? [data] : []) as DivBCampaignRunRecord[];
  return rows[0] ?? null;
}

export async function agentSubmitCampaignPlan(input: {
  runId: string;
  claimToken: string;
  jobCode: "B1" | "B4";
  plan: Record<string, unknown>;
  shortagesFound: boolean;
  executionId?: string;
  idempotencyKey?: string;
}) {
  const db = getSocialMediaAdmin();
  const { data, error } = await db.rpc("submit_campaign_plan", {
    p_run_id: input.runId,
    p_claim_token: input.claimToken,
    p_plan: input.plan,
    p_shortages_found: input.shortagesFound,
    p_execution_id: input.executionId ?? null,
    p_idempotency_key: input.idempotencyKey ?? null,
    p_job_code: input.jobCode
  });
  if (error) throw mapDivisionBDbError(error);
  return data as DivBCampaignRunRecord;
}

export async function agentInitDeliverablesForApprovedRuns(jobCode: "B2" | "B5") {
  const db = getSocialMediaAdmin();
  const campaignType: CampaignType = jobCode === "B2" ? "social" : "newsletter";
  const targetTable = jobCode === "B2" ? "posts" : "newsletters";

  const { data: runs, error } = await db
    .from("campaign_runs")
    .select("*")
    .eq("status", "creating_content")
    .not("approved_plan_version", "is", null);

  if (error) throw mapDivisionBDbError(error);

  let created = 0;
  for (const raw of runs ?? []) {
    const run = raw as DivBCampaignRunRecord;
    if (run.campaign_snapshot?.campaign_type !== campaignType) continue;
    if (run.approved_plan_version !== run.plan_version) continue;
    const deliverables = run.plan?.deliverables ?? [];
    if (deliverables.length === 0) continue;

    const rows = deliverables.map((d) =>
      targetTable === "posts"
        ? {
            campaign_run_id: run.id,
            deliverable_key: d.id,
            plan_version: run.plan_version,
            content_type: d.type,
            title: d.title ?? null,
            source_references: d.source_references ?? [],
            status: "pending"
          }
        : {
            campaign_run_id: run.id,
            deliverable_key: d.id,
            plan_version: run.plan_version,
            subject: d.title ?? null,
            source_references: d.source_references ?? [],
            status: "pending"
          }
    );

    const { data: inserted, error: upErr } = await db
      .from(targetTable)
      .upsert(rows, { onConflict: "campaign_run_id,deliverable_key", ignoreDuplicates: true })
      .select("id");
    if (upErr) throw mapDivisionBDbError(upErr);
    created += (inserted ?? []).length;
  }

  return { initialized_count: created };
}

export async function agentClaimDeliverable(
  entityType: "post" | "newsletter",
  jobCode: "B2" | "B3" | "B5",
  claimedBy: string,
  leaseSeconds = 900
) {
  const db = getSocialMediaAdmin();
  const { data, error } = await db.rpc("claim_deliverable", {
    p_entity_type: entityType,
    p_job_code: jobCode,
    p_claimed_by: claimedBy,
    p_lease_seconds: leaseSeconds
  });
  if (error) throw mapDivisionBDbError(error);
  return (data as Record<string, unknown> | null) ?? null;
}

export async function agentSubmitDeliverable(input: {
  entityType: "post" | "newsletter";
  entityId: string;
  claimToken: string;
  jobCode: "B2" | "B3" | "B5";
  payload: Record<string, unknown>;
  executionId?: string;
  idempotencyKey?: string;
}) {
  const db = getSocialMediaAdmin();
  const { data, error } = await db.rpc("submit_deliverable", {
    p_entity_type: input.entityType,
    p_entity_id: input.entityId,
    p_claim_token: input.claimToken,
    p_payload: input.payload,
    p_execution_id: input.executionId ?? null,
    p_idempotency_key: input.idempotencyKey ?? null,
    p_job_code: input.jobCode
  });
  if (error) throw mapDivisionBDbError(error);
  return data as Record<string, unknown>;
}

export async function agentFailClaim(input: {
  entityType: "campaign_run" | "post" | "newsletter";
  entityId: string;
  claimToken: string;
  errorMessage: string;
  retryable: boolean;
  executionId?: string;
  jobCode?: DivBJobCode;
}) {
  const db = getSocialMediaAdmin();
  const { error } = await db.rpc("fail_claim", {
    p_entity_type: input.entityType,
    p_entity_id: input.entityId,
    p_claim_token: input.claimToken,
    p_error_message: input.errorMessage,
    p_retryable: input.retryable,
    p_execution_id: input.executionId ?? null,
    p_job_code: input.jobCode ?? null
  });
  if (error) throw mapDivisionBDbError(error);
  return { recorded: true };
}

export async function agentRecordNotificationOutcome(input: {
  idempotencyKey: string;
  campaignRunId?: string | null;
  entityId: string;
  jobCode?: DivBJobCode;
  status: "sent" | "failed";
  providerMessageId?: string;
  threadId?: string;
  errorMessage?: string;
  actorId: string;
}) {
  if (input.status === "sent" && !input.providerMessageId) {
    throw new AppError("VALIDATION_ERROR", "provider_message_id is required to confirm sent notification.", 400);
  }
  const db = getSocialMediaAdmin();
  const outcomeKey = `${input.idempotencyKey}:${input.status}`;
  const { error } = await db.from("activity_logs").insert({
    campaign_run_id: input.campaignRunId ?? null,
    actor_type: "agent",
    actor_id: input.actorId,
    job_code: input.jobCode ?? null,
    action: input.status === "sent" ? "notification_sent" : "notification_failed",
    entity_type: "notification",
    entity_id: input.entityId,
    idempotency_key: outcomeKey,
    status: input.status === "sent" ? "succeeded" : "failed",
    details: {
      base_notification_key: input.idempotencyKey,
      provider_message_id: input.providerMessageId ?? null,
      thread_id: input.threadId ?? null,
      error_message: input.errorMessage ?? null
    }
  });
  if (error && error.code !== "23505") throw mapDivisionBDbError(error);
  return { recorded: true, duplicate: error?.code === "23505" };
}
