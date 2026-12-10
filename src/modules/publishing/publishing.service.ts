import { randomUUID } from "node:crypto";
import { getOpsStore } from "@/lib/database/store";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { validateExternalHttpUrl } from "@/lib/security/url";
import { recordAuditLog } from "@/modules/audit/audit.service";
import { createNotification } from "@/modules/notifications/notifications.service";
import { requireHumanActor, requirePermission } from "@/modules/permissions/permissions.service";
import { getApprovalPolicy, getWorkflowByCode } from "@/modules/workflows/workflows.service";
import {
  AuthenticatedActor,
  ContentItemRecord,
  ContentRevisionRecord,
  ExternalContentMappingRecord,
  PublicationAttemptRecord,
  PublicationJobRecord
} from "@/types/domain";

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
  blockedReason: string | null;
}

export function evaluatePublicationEligibility(
  item: ContentItemRecord,
  revision: ContentRevisionRecord
): EligibilityResult {
  const store = getOpsStore();
  const reasons: string[] = [];
  let blockedReason: string | null = null;

  if (item.archived_at) {
    reasons.push("Record is archived.");
  }
  if (item.review_status !== "approved" || item.approved_revision_id !== revision.id) {
    reasons.push("Revision is not approved.");
  }

  const dest = store.state.destinations.find((d) => d.destination_code === "neighbourhood_voice_website");
  if (!dest || !dest.enabled) {
    reasons.push("Destination neighbourhood_voice_website is disabled.");
  }

  const nowMs = Date.now();
  if (item.content_type === "event" && revision.event_data) {
    const endOrStart = revision.event_data.ends_at ?? revision.event_data.starts_at;
    if (new Date(endOrStart).getTime() <= nowMs) {
      reasons.push("Event has already expired.");
    }
  }

  if (item.content_type === "offer" && revision.offer_data) {
    if (revision.offer_data.expires_at && new Date(revision.offer_data.expires_at).getTime() <= nowMs) {
      reasons.push("Offer has expired.");
    }

    const bizId = revision.offer_data.business_content_item_id;
    const biz = store.state.contentItems.find((i) => i.id === bizId && i.content_type === "business");
    if (!biz || biz.archived_at || biz.review_status !== "approved" || !biz.approved_revision_id) {
      blockedReason = "Associated business does not have an approved revision.";
    } else if (dest) {
      const bizMapping = store.state.externalMappings.find(
        (m) => m.content_item_id === biz.id && m.destination_id === dest.id
      );
      if (!bizMapping) {
        blockedReason = "Waiting for associated business to be published and receive an external_record_id.";
      }
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    blockedReason
  };
}

export function ensurePublicationJobForApprovedItem(
  item: ContentItemRecord,
  revision: ContentRevisionRecord,
  actor?: AuthenticatedActor
): PublicationJobRecord | null {
  const store = getOpsStore();
  const dest = store.state.destinations.find((d) => d.destination_code === "neighbourhood_voice_website");
  if (!dest) return null;

  const eligibility = evaluatePublicationEligibility(item, revision);
  if (!eligibility.eligible) {
    return null;
  }

  const existingActive = store.state.publicationJobs.find(
    (j) =>
      j.content_item_id === item.id &&
      j.destination_id === dest.id &&
      !["published", "cancelled"].includes(j.status)
  );
  if (existingActive) {
    existingActive.content_revision_id = revision.id;
    existingActive.blocked_reason = eligibility.blockedReason;
    existingActive.updated_at = new Date().toISOString();
    return existingActive;
  }

  const existingMapping = store.state.externalMappings.find(
    (m) => m.content_item_id === item.id && m.destination_id === dest.id
  );
  const policy = getApprovalPolicy(item.content_type);
  const now = new Date().toISOString();

  const job: PublicationJobRecord = {
    id: randomUUID(),
    content_item_id: item.id,
    content_revision_id: revision.id,
    destination_id: dest.id,
    operation_type: existingMapping ? "update" : "create",
    status: "queued",
    priority: 100,
    approval_status: policy.separate_publication_approval ? "pending" : "not_required",
    approved_by_user_id: null,
    approved_at: null,
    claimed_by_agent_id: null,
    claimed_at: null,
    claim_expires_at: null,
    blocked_reason: eligibility.blockedReason,
    created_at: now,
    updated_at: now,
    completed_at: null
  };

  store.state.publicationJobs.unshift(job);

  recordAuditLog({
    actorType: actor?.type ?? "system",
    actorId: actor?.id ?? null,
    actorLabel: actor?.name ?? "Publication Queue Service",
    action: "publication.queued",
    resourceType: "publication_job",
    resourceId: job.id,
    workflowId: getWorkflowByCode("W04B").id,
    afterData: {
      content_item_id: item.id,
      operation_type: job.operation_type,
      approval_status: job.approval_status,
      blocked_reason: job.blocked_reason
    }
  });

  return job;
}

export function reevaluateBlockedJobsForBusiness(businessItemId: string): number {
  const store = getOpsStore();
  let unblockedCount = 0;

  for (const job of store.state.publicationJobs) {
    if (!job.blocked_reason || job.status !== "queued") continue;
    const item = store.state.contentItems.find((i) => i.id === job.content_item_id);
    const rev = store.state.revisions.find((r) => r.id === job.content_revision_id);
    if (!item || !rev) continue;

    if (item.content_type === "offer" && rev.offer_data?.business_content_item_id === businessItemId) {
      const eligibility = evaluatePublicationEligibility(item, rev);
      if (eligibility.eligible && !eligibility.blockedReason) {
        job.blocked_reason = null;
        job.updated_at = new Date().toISOString();
        unblockedCount++;
      }
    }
  }

  return unblockedCount;
}

export function approvePublicationJob(jobId: string, actor: AuthenticatedActor): PublicationJobRecord {
  const human = requireHumanActor(actor);
  requirePermission(human, "publications.retry", "You do not have permission to approve publication jobs.");
  const store = getOpsStore();
  const job = store.state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");

  job.approval_status = "approved";
  job.approved_by_user_id = human.id;
  job.approved_at = new Date().toISOString();
  job.updated_at = job.approved_at;

  recordAuditLog({
    actorType: "human",
    actorId: human.id,
    actorLabel: human.name,
    action: "publication.approved",
    resourceType: "publication_job",
    resourceId: job.id,
    workflowId: getWorkflowByCode("W04B").id,
    afterData: { approval_status: "approved" }
  });

  return job;
}

export function getEnrichedPublicationJob(jobId: string) {
  const store = getOpsStore();
  const job = store.state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");

  const item = store.state.contentItems.find((i) => i.id === job.content_item_id);
  const rev = store.state.revisions.find((r) => r.id === job.content_revision_id);
  const dest = store.state.destinations.find((d) => d.id === job.destination_id);
  const mapping = store.state.externalMappings.find(
    (m) => m.content_item_id === job.content_item_id && m.destination_id === job.destination_id
  );
  const attempts = store.state.publicationAttempts
    .filter((a) => a.publication_job_id === job.id)
    .sort((a, b) => b.attempt_number - a.attempt_number);

  let businessDependency: { business_id: string; external_record_id: string | null; external_url: string | null } | null = null;
  if (item?.content_type === "offer" && rev?.offer_data && dest) {
    const bizMap = store.state.externalMappings.find(
      (m) => m.content_item_id === rev.offer_data!.business_content_item_id && m.destination_id === dest.id
    );
    businessDependency = {
      business_id: rev.offer_data.business_content_item_id,
      external_record_id: bizMap?.external_record_id ?? null,
      external_url: bizMap?.external_url ?? null
    };
  }

  const title =
    rev?.event_data?.title ?? rev?.business_data?.business_name ?? rev?.offer_data?.title ?? "Untitled";

  return {
    job,
    title,
    content_type: item?.content_type ?? "event",
    destination: dest?.destination_code ?? "neighbourhood_voice_website",
    revision_number: rev?.revision_number ?? 1,
    content: rev?.event_data ?? rev?.business_data ?? rev?.offer_data ?? null,
    sources: rev?.sources ?? [],
    media: rev?.media ?? [],
    external_mapping: mapping ?? null,
    dependencies: businessDependency ? { business: businessDependency } : {},
    attempts
  };
}

export function listPublicationJobs(filter: {
  status?: string;
  eligibleOnly?: boolean;
} = {}) {
  const store = getOpsStore();
  let jobs = store.state.publicationJobs;

  if (filter.status) {
    jobs = jobs.filter((j) => j.status === filter.status);
  }

  if (filter.eligibleOnly) {
    jobs = jobs.filter((j) => {
      if (j.status !== "queued") return false;
      if (j.approval_status !== "approved" && j.approval_status !== "not_required") return false;
      if (j.blocked_reason) return false;
      const item = store.state.contentItems.find((i) => i.id === j.content_item_id);
      const rev = store.state.revisions.find((r) => r.id === j.content_revision_id);
      if (!item || !rev) return false;
      const elig = evaluatePublicationEligibility(item, rev);
      return elig.eligible && !elig.blockedReason;
    });
  }

  return jobs.map((j) => getEnrichedPublicationJob(j.id));
}

export function claimPublicationJob(
  jobId: string,
  agent: Extract<AuthenticatedActor, { type: "agent" }>,
  leaseSeconds = Number(process.env.PUBLICATION_CLAIM_LEASE_SECONDS || 300)
): PublicationJobRecord {
  const store = getOpsStore();
  const job = store.state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");

  const item = store.state.contentItems.find((i) => i.id === job.content_item_id);
  const rev = store.state.revisions.find((r) => r.id === job.content_revision_id);
  if (!item || !rev) throw new NotFoundError("Associated content revision not found.");

  const elig = evaluatePublicationEligibility(item, rev);
  if (!elig.eligible) {
    throw new ConflictError(`Content is not eligible for publication: ${elig.reasons.join(" ")}`, "NOT_ELIGIBLE");
  }
  if (elig.blockedReason) {
    job.blocked_reason = elig.blockedReason;
    throw new ConflictError(elig.blockedReason, "DEPENDENCY_BLOCKED");
  }
  if (job.approval_status !== "approved" && job.approval_status !== "not_required") {
    throw new ConflictError("Publication job has not been approved for release.", "APPROVAL_REQUIRED");
  }

  const nowMs = Date.now();
  const leaseExpired = job.status === "claimed" && job.claim_expires_at && new Date(job.claim_expires_at).getTime() <= nowMs;

  if (job.status !== "queued" && !leaseExpired) {
    throw new ConflictError(`Publication job is already in status "${job.status}".`, "JOB_ALREADY_CLAIMED");
  }

  const now = new Date(nowMs).toISOString();
  job.status = "claimed";
  job.claimed_by_agent_id = agent.id;
  job.claimed_at = now;
  job.claim_expires_at = new Date(nowMs + leaseSeconds * 1000).toISOString();
  job.updated_at = now;

  recordAuditLog({
    actorType: "agent",
    actorId: agent.id,
    actorLabel: agent.agent_code,
    action: "publication.claimed",
    resourceType: "publication_job",
    resourceId: job.id,
    workflowId: getWorkflowByCode("W04B").id,
    afterData: { claimed_by_agent_id: agent.id, claim_expires_at: job.claim_expires_at }
  });

  return job;
}

export function heartbeatPublicationJob(
  jobId: string,
  agent: Extract<AuthenticatedActor, { type: "agent" }>,
  leaseSeconds = Number(process.env.PUBLICATION_CLAIM_LEASE_SECONDS || 300)
): PublicationJobRecord {
  const job = getOpsStore().state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");
  if (job.claimed_by_agent_id !== agent.id || !["claimed", "publishing"].includes(job.status)) {
    throw new ForbiddenError("You do not hold an active claim on this publication job.");
  }
  job.claim_expires_at = new Date(Date.now() + leaseSeconds * 1000).toISOString();
  job.updated_at = new Date().toISOString();
  return job;
}

export function startPublicationJob(
  jobId: string,
  agent: Extract<AuthenticatedActor, { type: "agent" }>,
  runId?: string | null
): PublicationAttemptRecord {
  const store = getOpsStore();
  const job = store.state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");
  if (job.claimed_by_agent_id !== agent.id || job.status !== "claimed") {
    throw new ForbiddenError("Job must be claimed by this agent before starting.");
  }

  const prevAttempts = store.state.publicationAttempts.filter((a) => a.publication_job_id === job.id);
  const nextNum = prevAttempts.reduce((m, a) => Math.max(m, a.attempt_number), 0) + 1;
  const now = new Date().toISOString();

  job.status = "publishing";
  job.updated_at = now;

  const attempt: PublicationAttemptRecord = {
    id: randomUUID(),
    publication_job_id: job.id,
    agent_id: agent.id,
    run_id: runId ?? null,
    attempt_number: nextNum,
    status: "started",
    started_at: now,
    finished_at: null,
    error_code: null,
    error_message: null,
    retryable: false,
    execution_notes: null,
    result_metadata: {}
  };
  store.state.publicationAttempts.push(attempt);
  return attempt;
}

export async function completePublicationJob(
  jobId: string,
  agent: Extract<AuthenticatedActor, { type: "agent" }>,
  input: {
    external_record_id: string;
    published_url?: string | null;
    published_at?: string | null;
    execution_notes?: string | null;
    result_metadata?: Record<string, unknown>;
  }
) {
  const store = getOpsStore();
  const job = store.state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");
  if (job.claimed_by_agent_id !== agent.id || !["claimed", "publishing"].includes(job.status)) {
    throw new ForbiddenError("You do not hold an active claim on this publication job.");
  }
  if (!input.external_record_id || input.external_record_id.trim().length === 0) {
    throw new ValidationError("external_record_id is required to complete a publication.");
  }

  const safeUrl = input.published_url ? validateExternalHttpUrl(input.published_url, "published_url") : null;
  const now = new Date().toISOString();
  const publishedAt = input.published_at ?? now;

  // Finish or create attempt
  let attempt = store.state.publicationAttempts
    .filter((a) => a.publication_job_id === job.id && a.agent_id === agent.id)
    .sort((a, b) => b.attempt_number - a.attempt_number)[0];

  if (!attempt || attempt.status !== "started") {
    const nextNum =
      store.state.publicationAttempts
        .filter((a) => a.publication_job_id === job.id)
        .reduce((m, a) => Math.max(m, a.attempt_number), 0) + 1;
    attempt = {
      id: randomUUID(),
      publication_job_id: job.id,
      agent_id: agent.id,
      run_id: null,
      attempt_number: nextNum,
      status: "succeeded",
      started_at: now,
      finished_at: now,
      error_code: null,
      error_message: null,
      retryable: false,
      execution_notes: input.execution_notes ?? null,
      result_metadata: input.result_metadata ?? {}
    };
    store.state.publicationAttempts.push(attempt);
  } else {
    attempt.status = "succeeded";
    attempt.finished_at = now;
    attempt.execution_notes = input.execution_notes ?? null;
    attempt.result_metadata = input.result_metadata ?? {};
  }

  job.status = "published";
  job.completed_at = now;
  job.updated_at = now;

  // Upsert external mapping (unique per content_item_id + destination_id)
  let mapping = store.state.externalMappings.find(
    (m) => m.content_item_id === job.content_item_id && m.destination_id === job.destination_id
  );
  if (mapping) {
    mapping.external_record_id = input.external_record_id;
    mapping.external_url = safeUrl;
    mapping.last_published_revision_id = job.content_revision_id;
    mapping.last_published_at = publishedAt;
    mapping.updated_at = now;
  } else {
    mapping = {
      id: randomUUID(),
      content_item_id: job.content_item_id,
      destination_id: job.destination_id,
      external_record_id: input.external_record_id,
      external_url: safeUrl,
      verified_by_user_id: null,
      verified_at: null,
      last_published_revision_id: job.content_revision_id,
      first_published_at: publishedAt,
      last_published_at: publishedAt,
      created_at: now,
      updated_at: now
    };
    store.state.externalMappings.push(mapping);
  }

  // If this was a business, unblock any waiting offers
  const item = store.state.contentItems.find((i) => i.id === job.content_item_id);
  if (item?.content_type === "business") {
    reevaluateBlockedJobsForBusiness(item.id);
  }

  recordAuditLog({
    actorType: "agent",
    actorId: agent.id,
    actorLabel: agent.agent_code,
    action: "publication.completed",
    resourceType: "publication_job",
    resourceId: job.id,
    workflowId: getWorkflowByCode("W04B").id,
    afterData: {
      external_record_id: mapping.external_record_id,
      external_url: mapping.external_url
    }
  });

  await createNotification({
    notificationType: "publication_completed",
    title: "Publication completed",
    message: `${agent.agent_code} reported publication (${mapping.external_record_id}).`,
    resourceType: "publication_job",
    resourceId: job.id,
    actionUrl: `/publishing/${job.id}`
  });

  return { job, mapping, attempt };
}

export async function failPublicationJob(
  jobId: string,
  agent: Extract<AuthenticatedActor, { type: "agent" }>,
  input: {
    error_code: string;
    error_message: string;
    retryable?: boolean;
    ambiguous?: boolean;
    execution_notes?: string | null;
  }
) {
  const store = getOpsStore();
  const job = store.state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");
  if (job.claimed_by_agent_id !== agent.id || !["claimed", "publishing"].includes(job.status)) {
    throw new ForbiddenError("You do not hold an active claim on this publication job.");
  }

  const now = new Date().toISOString();
  const nextStatus = input.ambiguous ? "verification_required" : "failed";

  let attempt = store.state.publicationAttempts
    .filter((a) => a.publication_job_id === job.id && a.agent_id === agent.id)
    .sort((a, b) => b.attempt_number - a.attempt_number)[0];

  if (!attempt || attempt.status !== "started") {
    const nextNum =
      store.state.publicationAttempts
        .filter((a) => a.publication_job_id === job.id)
        .reduce((m, a) => Math.max(m, a.attempt_number), 0) + 1;
    attempt = {
      id: randomUUID(),
      publication_job_id: job.id,
      agent_id: agent.id,
      run_id: null,
      attempt_number: nextNum,
      status: input.ambiguous ? "verification_required" : "failed",
      started_at: now,
      finished_at: now,
      error_code: input.error_code,
      error_message: input.error_message,
      retryable: input.retryable ?? false,
      execution_notes: input.execution_notes ?? null,
      result_metadata: {}
    };
    store.state.publicationAttempts.push(attempt);
  } else {
    attempt.status = input.ambiguous ? "verification_required" : "failed";
    attempt.finished_at = now;
    attempt.error_code = input.error_code;
    attempt.error_message = input.error_message;
    attempt.retryable = input.retryable ?? false;
    attempt.execution_notes = input.execution_notes ?? null;
  }

  job.status = nextStatus;
  job.updated_at = now;

  recordAuditLog({
    actorType: "agent",
    actorId: agent.id,
    actorLabel: agent.agent_code,
    action: "publication.failed",
    resourceType: "publication_job",
    resourceId: job.id,
    workflowId: getWorkflowByCode("W04B").id,
    afterData: { status: nextStatus, error_code: input.error_code, retryable: attempt.retryable }
  });

  await createNotification({
    notificationType: input.ambiguous ? "publication_requires_verification" : "publication_failed",
    title: input.ambiguous ? "Publication requires verification" : "Publication failed",
    message: `${agent.agent_code}: ${input.error_message}`,
    resourceType: "publication_job",
    resourceId: job.id,
    actionUrl: `/publishing/${job.id}`
  });

  return { job, attempt };
}

export function retryPublicationJob(jobId: string, actor: AuthenticatedActor): PublicationJobRecord {
  const human = requireHumanActor(actor);
  requirePermission(human, "publications.retry");
  const job = getOpsStore().state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");
  if (job.status !== "failed") {
    throw new ConflictError("Only failed jobs can be queued for retry. Resolve verification_required jobs first.");
  }

  job.status = "queued";
  job.claimed_by_agent_id = null;
  job.claimed_at = null;
  job.claim_expires_at = null;
  job.updated_at = new Date().toISOString();

  recordAuditLog({
    actorType: "human",
    actorId: human.id,
    actorLabel: human.name,
    action: "publication.retried",
    resourceType: "publication_job",
    resourceId: job.id,
    workflowId: getWorkflowByCode("W04B").id,
    afterData: { status: "queued" }
  });

  return job;
}

export function reconcilePublicationJob(
  jobId: string,
  actor: AuthenticatedActor,
  input: {
    outcome: "verified_published" | "confirmed_not_published";
    external_record_id?: string;
    external_url?: string | null;
  }
) {
  const human = requireHumanActor(actor);
  requirePermission(human, "publications.retry");
  const store = getOpsStore();
  const job = store.state.publicationJobs.find((j) => j.id === jobId);
  if (!job) throw new NotFoundError("Publication job not found.");

  const now = new Date().toISOString();
  let mapping: ExternalContentMappingRecord | null = null;

  if (input.outcome === "verified_published") {
    if (!input.external_record_id) {
      throw new ValidationError("external_record_id is required when reconciling as published.");
    }
    const safeUrl = input.external_url ? validateExternalHttpUrl(input.external_url, "external_url") : null;
    mapping = store.state.externalMappings.find(
      (m) => m.content_item_id === job.content_item_id && m.destination_id === job.destination_id
    ) ?? null;

    if (mapping) {
      mapping.external_record_id = input.external_record_id;
      mapping.external_url = safeUrl;
      mapping.verified_by_user_id = human.id;
      mapping.verified_at = now;
      mapping.last_published_revision_id = job.content_revision_id;
      mapping.last_published_at = now;
      mapping.updated_at = now;
    } else {
      mapping = {
        id: randomUUID(),
        content_item_id: job.content_item_id,
        destination_id: job.destination_id,
        external_record_id: input.external_record_id,
        external_url: safeUrl,
        verified_by_user_id: human.id,
        verified_at: now,
        last_published_revision_id: job.content_revision_id,
        first_published_at: now,
        last_published_at: now,
        created_at: now,
        updated_at: now
      };
      store.state.externalMappings.push(mapping);
    }

    job.status = "published";
    job.completed_at = now;
    job.updated_at = now;

    const item = store.state.contentItems.find((i) => i.id === job.content_item_id);
    if (item?.content_type === "business") {
      reevaluateBlockedJobsForBusiness(item.id);
    }
  } else {
    job.status = "failed";
    job.claimed_by_agent_id = null;
    job.claimed_at = null;
    job.claim_expires_at = null;
    job.updated_at = now;
  }

  recordAuditLog({
    actorType: "human",
    actorId: human.id,
    actorLabel: human.name,
    action: "publication.reconciled",
    resourceType: "publication_job",
    resourceId: job.id,
    workflowId: getWorkflowByCode("W04B").id,
    afterData: { outcome: input.outcome, status: job.status, external_record_id: input.external_record_id ?? null }
  });

  return { job, mapping };
}
