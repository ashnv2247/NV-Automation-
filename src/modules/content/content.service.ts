import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getOpsStore } from "@/lib/database/store";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { hashRequestPayload } from "@/lib/security/crypto";
import { slugify } from "@/lib/security/url";
import { recordAuditLog } from "@/modules/audit/audit.service";
import { createNotification } from "@/modules/notifications/notifications.service";
import { assertValidReviewTransition, getApprovalPolicy, getWorkflowByCode } from "@/modules/workflows/workflows.service";
import {
  AuthenticatedActor,
  BusinessData,
  ContentItemRecord,
  ContentReviewRecord,
  ContentRevisionRecord,
  ContentSourceRecord,
  ContentType,
  EventData,
  OfferData
} from "@/types/domain";
import { findDuplicateCandidates } from "./duplicates.service";
import {
  businessSubmissionSchema,
  eventSubmissionSchema,
  offerSubmissionSchema,
  sourceInputSchema
} from "./schemas";

export interface EnrichedContentItem {
  item: ContentItemRecord;
  current_revision: ContentRevisionRecord | null;
  approved_revision: ContentRevisionRecord | null;
  revisions: ContentRevisionRecord[];
  reviews: ContentReviewRecord[];
  title: string;
  publication_status: string | null;
  external_record_id: string | null;
  external_url: string | null;
}

function getTitleFromRevision(rev: ContentRevisionRecord | null): string {
  if (!rev) return "Untitled";
  return rev.event_data?.title ?? rev.business_data?.business_name ?? rev.offer_data?.title ?? "Untitled";
}

export function enrichContentItem(item: ContentItemRecord): EnrichedContentItem {
  const store = getOpsStore();
  const revisions = store.state.revisions
    .filter((r) => r.content_item_id === item.id)
    .sort((a, b) => b.revision_number - a.revision_number);
  const currentRevision = revisions.find((r) => r.id === item.current_revision_id) ?? revisions[0] ?? null;
  const approvedRevision = item.approved_revision_id
    ? revisions.find((r) => r.id === item.approved_revision_id) ?? null
    : null;
  const reviews = store.state.reviews
    .filter((r) => r.content_item_id === item.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const latestJob = store.state.publicationJobs
    .filter((j) => j.content_item_id === item.id)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
  const mapping = store.state.externalMappings.find((m) => m.content_item_id === item.id);

  return {
    item,
    current_revision: currentRevision,
    approved_revision: approvedRevision,
    revisions,
    reviews,
    title: getTitleFromRevision(currentRevision),
    publication_status: latestJob?.status ?? null,
    external_record_id: mapping?.external_record_id ?? null,
    external_url: mapping?.external_url ?? null
  };
}

export function listContentItems(filter: {
  contentType?: ContentType;
  reviewStatus?: string;
  search?: string;
  page?: number;
  pageSize?: number;
} = {}) {
  const store = getOpsStore();
  let items = store.state.contentItems.filter((i) => !i.archived_at);
  if (filter.contentType) {
    items = items.filter((i) => i.content_type === filter.contentType);
  }
  if (filter.reviewStatus) {
    items = items.filter((i) => i.review_status === filter.reviewStatus);
  }

  let enriched = items.map(enrichContentItem);

  if (filter.search) {
    const q = filter.search.toLowerCase();
    enriched = enriched.filter((e) => e.title.toLowerCase().includes(q));
  }

  enriched.sort((a, b) => b.item.updated_at.localeCompare(a.item.updated_at));

  const page = Math.max(1, filter.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filter.pageSize ?? 25));
  const total = enriched.length;
  const paginated = enriched.slice((page - 1) * pageSize, page * pageSize);

  return { items: paginated, total, page, pageSize };
}

export function getContentItemById(id: string): EnrichedContentItem {
  const item = getOpsStore().state.contentItems.find((i) => i.id === id);
  if (!item) throw new NotFoundError(`Content item ${id} not found.`);
  return enrichContentItem(item);
}

function buildSources(
  revisionId: string,
  sourcesInput: z.infer<typeof sourceInputSchema>[],
  actor: AuthenticatedActor
): ContentSourceRecord[] {
  if (actor.type === "agent" && sourcesInput.length === 0) {
    throw new ValidationError("External agent submissions must include at least one source reference.");
  }
  const now = new Date().toISOString();
  return sourcesInput.map((s) => ({
    id: randomUUID(),
    content_revision_id: revisionId,
    source_url: s.url,
    source_title: s.title ?? null,
    source_type: s.source_type,
    publisher_name: s.publisher_name ?? null,
    accessed_at: now,
    published_at: s.published_at ?? null,
    verification_status: actor.type === "human" ? "human_verified" : "agent_reported",
    verification_notes: s.verification_notes ?? null,
    created_at: now
  }));
}

export function checkIdempotency<T>(
  actorKey: string,
  idempotencyKey: string | null,
  endpoint: string,
  payload: unknown
): { hit: true; status: number; body: T } | { hit: false; requestHash: string } {
  const requestHash = hashRequestPayload(payload);
  if (!idempotencyKey) return { hit: false, requestHash };

  const existing = getOpsStore().state.idempotencyKeys.find(
    (k) => k.actor_key === actorKey && k.idempotency_key === idempotencyKey && k.endpoint === endpoint
  );
  if (!existing) return { hit: false, requestHash };

  if (existing.request_hash !== requestHash) {
    throw new ConflictError("Idempotency-Key reused with a different request payload.", "IDEMPOTENCY_CONFLICT");
  }

  return { hit: true, status: existing.response_status, body: existing.response_body as T };
}

export function saveIdempotency(
  actorKey: string,
  idempotencyKey: string | null,
  endpoint: string,
  requestHash: string,
  status: number,
  body: unknown
): void {
  if (!idempotencyKey) return;
  getOpsStore().state.idempotencyKeys.push({
    actor_key: actorKey,
    idempotency_key: idempotencyKey,
    endpoint,
    request_hash: requestHash,
    response_status: status,
    response_body: body,
    created_at: new Date().toISOString()
  });
}

async function applySubmissionAndPolicy(
  item: ContentItemRecord,
  revision: ContentRevisionRecord,
  actor: AuthenticatedActor,
  onAutoApproved?: (item: ContentItemRecord, revision: ContentRevisionRecord) => void
) {
  const store = getOpsStore();
  const w01 = getWorkflowByCode("W01");
  const policy = getApprovalPolicy(item.content_type);

  item.review_status = "submitted";
  item.updated_at = new Date().toISOString();

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "content.submitted",
    resourceType: item.content_type,
    resourceId: item.id,
    workflowId: w01.id,
    afterData: { revision_number: revision.revision_number, review_status: "submitted" }
  });

  if (!policy.approval_required) {
    // Policy auto-approval (never falsely attributed to a human)
    item.review_status = "approved";
    item.approved_revision_id = revision.id;
    item.updated_at = new Date().toISOString();

    const review: ContentReviewRecord = {
      id: randomUUID(),
      content_item_id: item.id,
      content_revision_id: revision.id,
      decision: "policy_auto_approved",
      reviewer_user_id: null,
      reviewer_name: "Approval Policy (Auto)",
      is_policy_auto_approved: true,
      feedback: "Automatically approved per workflow approval policy.",
      rejection_reason: null,
      created_at: new Date().toISOString()
    };
    store.state.reviews.push(review);

    recordAuditLog({
      actorType: "system",
      actorId: null,
      actorLabel: "Approval Policy Engine",
      action: "content.policy_auto_approved",
      resourceType: item.content_type,
      resourceId: item.id,
      workflowId: w01.id,
      afterData: { revision_id: revision.id, is_policy_auto_approved: true }
    });

    if (onAutoApproved) onAutoApproved(item, revision);
  } else {
    await createNotification({
      notificationType: "submission_awaiting_review",
      title: `New ${item.content_type} awaiting review`,
      message: `${actor.name} submitted "${getTitleFromRevision(revision)}" for review.`,
      resourceType: item.content_type,
      resourceId: item.id,
      actionUrl: "/reviews"
    });
  }
}

export async function createEventItem(
  rawInput: unknown,
  actor: AuthenticatedActor,
  onAutoApproved?: (item: ContentItemRecord, revision: ContentRevisionRecord) => void
): Promise<EnrichedContentItem> {
  const input = eventSubmissionSchema.parse(rawInput);
  const store = getOpsStore();
  const w01 = getWorkflowByCode("W01");
  const now = new Date().toISOString();

  if (input.organizer?.related_business_id) {
    const biz = store.state.contentItems.find(
      (i) => i.id === input.organizer!.related_business_id && i.content_type === "business" && !i.archived_at
    );
    if (!biz) throw new ValidationError("Referenced related_business_id does not exist.");
  }

  const itemId = randomUUID();
  const revId = randomUUID();
  const duplicates = findDuplicateCandidates({
    content_type: "event",
    title: input.title,
    starts_at: input.starts_at,
    venue_name: input.venue?.name ?? null
  });

  const eventData: EventData = {
    title: input.title,
    slug: `${slugify(input.title)}-${itemId.slice(0, 6)}`,
    event_type_slug: input.event_type,
    category_slug: input.category ?? null,
    tags: input.tags,
    short_description: input.short_description ?? null,
    full_description: input.description ?? null,
    highlights: input.highlights,
    intended_audience: input.intended_audience ?? null,
    starts_at: input.starts_at,
    ends_at: input.ends_at ?? null,
    timezone: input.timezone,
    all_day: input.all_day,
    registration_deadline: input.registration_deadline ?? null,
    recurrence_info: input.recurrence_info ?? null,
    venue_name: input.venue?.name ?? null,
    address_line: input.venue?.address_line ?? null,
    locality: input.venue?.locality ?? null,
    city: input.venue?.city ?? null,
    state_region: input.venue?.state_region ?? null,
    postal_code: input.venue?.postal_code ?? null,
    country: input.venue?.country ?? "Australia",
    latitude: input.venue?.latitude ?? null,
    longitude: input.venue?.longitude ?? null,
    is_online: input.is_online,
    online_event_url: input.online_event_url ?? null,
    organizer_name: input.organizer?.name ?? null,
    related_business_id: input.organizer?.related_business_id ?? null,
    organizer_contact: input.organizer?.contact ?? null,
    organizer_website: input.organizer?.website ?? null,
    is_free: input.is_free ?? null,
    ticket_price: input.ticket_price ?? null,
    currency: input.currency,
    registration_url: input.registration_url ?? null,
    booking_info: input.booking_info ?? null,
    image_url: input.image_url ?? null,
    featured_media_id: input.featured_media_id ?? null,
    additional_media_ids: input.additional_media_ids,
    research_notes: input.research_notes ?? null,
    verified_at: now
  };

  const sources = buildSources(revId, input.sources, actor);
  const warnings: string[] = [];
  if (new Date(input.starts_at).getTime() <= Date.now()) {
    warnings.push("Event start date is in the past; it will not be eligible for new publication.");
  }

  const item: ContentItemRecord = {
    id: itemId,
    content_type: "event",
    current_revision_id: revId,
    approved_revision_id: null,
    created_by_agent_id: actor.type === "agent" ? actor.id : null,
    created_by_user_id: actor.type === "human" ? actor.id : null,
    review_status: "draft",
    created_at: now,
    updated_at: now,
    archived_at: null
  };

  const revision: ContentRevisionRecord = {
    id: revId,
    content_item_id: itemId,
    revision_number: 1,
    submitted_by_agent_id: actor.type === "agent" ? actor.id : null,
    submitted_by_user_id: actor.type === "human" ? actor.id : null,
    run_id: input.run_id ?? null,
    submission_notes: input.submission_notes ?? null,
    validation_warnings: warnings,
    duplicate_warnings: duplicates,
    event_data: eventData,
    sources,
    media: [],
    created_at: now
  };

  store.state.contentItems.push(item);
  store.state.revisions.push(revision);

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "content.created",
    resourceType: "event",
    resourceId: itemId,
    workflowId: w01.id,
    afterData: { title: eventData.title, revision_number: 1 }
  });

  if (input.submit_immediately) {
    await applySubmissionAndPolicy(item, revision, actor, onAutoApproved);
  }

  return enrichContentItem(item);
}

export async function createBusinessItem(
  rawInput: unknown,
  actor: AuthenticatedActor,
  onAutoApproved?: (item: ContentItemRecord, revision: ContentRevisionRecord) => void
): Promise<EnrichedContentItem> {
  const input = businessSubmissionSchema.parse(rawInput);
  const store = getOpsStore();
  const w01 = getWorkflowByCode("W01");
  const now = new Date().toISOString();

  const itemId = randomUUID();
  const revId = randomUUID();
  const duplicates = findDuplicateCandidates({
    content_type: "business",
    title: input.business_name,
    website_url: input.official_website ?? null,
    phone: input.public_phone ?? null
  });

  const businessData: BusinessData = {
    business_name: input.business_name,
    slug: `${slugify(input.business_name)}-${itemId.slice(0, 6)}`,
    category_slug: input.category,
    subcategory_slug: input.subcategory ?? null,
    business_type: input.business_type ?? null,
    short_description: input.short_description ?? null,
    full_description: input.description ?? null,
    tags: input.tags,
    public_email: input.public_email ?? null,
    public_phone: input.public_phone ?? null,
    official_website: input.official_website ?? null,
    public_contact_name: input.public_contact_name ?? null,
    address_line_1: input.address_line_1 ?? null,
    address_line_2: input.address_line_2 ?? null,
    locality: input.locality ?? null,
    city: input.city ?? null,
    state_region: input.state_region ?? null,
    postal_code: input.postal_code ?? null,
    country: input.country ?? "Australia",
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    operating_hours: input.operating_hours,
    temporary_closure_info: input.temporary_closure_info ?? null,
    business_status: input.business_status,
    facebook_url: input.facebook_url ?? null,
    instagram_url: input.instagram_url ?? null,
    linkedin_url: input.linkedin_url ?? null,
    other_urls: input.other_urls,
    logo_url: input.logo_url ?? null,
    cover_image_url: input.cover_image_url ?? null,
    logo_media_id: null,
    cover_media_id: null,
    gallery_media_ids: [],
    research_notes: input.research_notes ?? null,
    verified_at: now
  };

  const sources = buildSources(revId, input.sources, actor);

  const item: ContentItemRecord = {
    id: itemId,
    content_type: "business",
    current_revision_id: revId,
    approved_revision_id: null,
    created_by_agent_id: actor.type === "agent" ? actor.id : null,
    created_by_user_id: actor.type === "human" ? actor.id : null,
    review_status: "draft",
    created_at: now,
    updated_at: now,
    archived_at: null
  };

  const revision: ContentRevisionRecord = {
    id: revId,
    content_item_id: itemId,
    revision_number: 1,
    submitted_by_agent_id: actor.type === "agent" ? actor.id : null,
    submitted_by_user_id: actor.type === "human" ? actor.id : null,
    run_id: input.run_id ?? null,
    submission_notes: input.submission_notes ?? null,
    validation_warnings: [],
    duplicate_warnings: duplicates,
    business_data: businessData,
    sources,
    media: [],
    created_at: now
  };

  store.state.contentItems.push(item);
  store.state.revisions.push(revision);

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "content.created",
    resourceType: "business",
    resourceId: itemId,
    workflowId: w01.id,
    afterData: { business_name: businessData.business_name, revision_number: 1 }
  });

  if (input.submit_immediately) {
    await applySubmissionAndPolicy(item, revision, actor, onAutoApproved);
  }

  return enrichContentItem(item);
}

export async function createOfferItem(
  rawInput: unknown,
  actor: AuthenticatedActor,
  onAutoApproved?: (item: ContentItemRecord, revision: ContentRevisionRecord) => void
): Promise<EnrichedContentItem> {
  const input = offerSubmissionSchema.parse(rawInput);
  if (!input.business_id) {
    throw new ValidationError("An offer must reference an existing business_id.");
  }

  const store = getOpsStore();
  const business = store.state.contentItems.find(
    (i) => i.id === input.business_id && i.content_type === "business" && !i.archived_at
  );
  if (!business) {
    throw new ValidationError("Associated business_id was not found or is archived.");
  }

  const w01 = getWorkflowByCode("W01");
  const now = new Date().toISOString();
  const itemId = randomUUID();
  const revId = randomUUID();

  const duplicates = findDuplicateCandidates({
    content_type: "offer",
    title: input.title,
    business_id: input.business_id,
    promo_code: input.promo_code ?? null
  });

  const offerData: OfferData = {
    business_content_item_id: input.business_id,
    title: input.title,
    slug: `${slugify(input.title)}-${itemId.slice(0, 6)}`,
    offer_type_slug: input.offer_type,
    category_slug: input.category ?? null,
    short_description: input.short_description ?? null,
    full_description: input.description ?? null,
    discount_type: input.discount_type ?? null,
    discount_value: input.discount_value ?? null,
    original_price: input.original_price ?? null,
    offer_price: input.offer_price ?? null,
    currency: input.currency,
    promo_code: input.promo_code ?? null,
    terms_and_conditions: input.terms_and_conditions ?? null,
    redemption_instructions: input.redemption_instructions ?? null,
    starts_at: input.starts_at ?? null,
    expires_at: input.expires_at ?? null,
    valid_days_hours: input.valid_days_hours ?? null,
    availability_notes: input.availability_notes ?? null,
    image_url: input.image_url ?? null,
    featured_media_id: null,
    supporting_media_ids: [],
    redemption_url: input.redemption_url ?? null,
    original_offer_url: input.original_offer_url ?? null,
    business_website: input.business_website ?? null,
    research_notes: input.research_notes ?? null,
    verified_at: now
  };

  const sources = buildSources(revId, input.sources, actor);
  const warnings: string[] = [];
  if (input.expires_at && new Date(input.expires_at).getTime() <= Date.now()) {
    warnings.push("Offer expiry date is in the past; it will not be eligible for new publication.");
  }

  const item: ContentItemRecord = {
    id: itemId,
    content_type: "offer",
    current_revision_id: revId,
    approved_revision_id: null,
    created_by_agent_id: actor.type === "agent" ? actor.id : null,
    created_by_user_id: actor.type === "human" ? actor.id : null,
    review_status: "draft",
    created_at: now,
    updated_at: now,
    archived_at: null
  };

  const revision: ContentRevisionRecord = {
    id: revId,
    content_item_id: itemId,
    revision_number: 1,
    submitted_by_agent_id: actor.type === "agent" ? actor.id : null,
    submitted_by_user_id: actor.type === "human" ? actor.id : null,
    run_id: input.run_id ?? null,
    submission_notes: input.submission_notes ?? null,
    validation_warnings: warnings,
    duplicate_warnings: duplicates,
    offer_data: offerData,
    sources,
    media: [],
    created_at: now
  };

  store.state.contentItems.push(item);
  store.state.revisions.push(revision);

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "content.created",
    resourceType: "offer",
    resourceId: itemId,
    workflowId: w01.id,
    afterData: { title: offerData.title, business_id: input.business_id, revision_number: 1 }
  });

  if (input.submit_immediately) {
    await applySubmissionAndPolicy(item, revision, actor, onAutoApproved);
  }

  return enrichContentItem(item);
}

export async function createContentRevision(
  contentItemId: string,
  expectedType: ContentType,
  rawInput: unknown,
  actor: AuthenticatedActor,
  onAutoApproved?: (item: ContentItemRecord, revision: ContentRevisionRecord) => void
): Promise<EnrichedContentItem> {
  const store = getOpsStore();
  const item = store.state.contentItems.find((i) => i.id === contentItemId && i.content_type === expectedType);
  if (!item) throw new NotFoundError(`${expectedType} ${contentItemId} not found.`);
  if (item.archived_at) throw new ConflictError("Cannot revise an archived record.");

  if (actor.type === "agent" && item.created_by_agent_id && item.created_by_agent_id !== actor.id) {
    throw new ForbiddenError("Agents can only submit new revisions for their own records.");
  }

  const existingRevisions = store.state.revisions.filter((r) => r.content_item_id === item.id);
  const nextRevNumber = existingRevisions.reduce((max, r) => Math.max(max, r.revision_number), 0) + 1;
  const revId = randomUUID();
  const now = new Date().toISOString();
  const w01 = getWorkflowByCode("W01");

  let sources: ContentSourceRecord[] = [];
  let submitImmediately = true;
  let submissionNotes: string | null = null;
  let runId: string | null = null;

  const newRevision: ContentRevisionRecord = {
    id: revId,
    content_item_id: item.id,
    revision_number: nextRevNumber,
    submitted_by_agent_id: actor.type === "agent" ? actor.id : null,
    submitted_by_user_id: actor.type === "human" ? actor.id : null,
    run_id: null,
    submission_notes: null,
    validation_warnings: [],
    duplicate_warnings: [],
    sources: [],
    media: [],
    created_at: now
  };

  if (expectedType === "event") {
    const parsed = eventSubmissionSchema.parse(rawInput);
    sources = buildSources(revId, parsed.sources, actor);
    submitImmediately = parsed.submit_immediately;
    submissionNotes = parsed.submission_notes ?? null;
    runId = parsed.run_id ?? null;
    newRevision.event_data = {
      title: parsed.title,
      slug: `${slugify(parsed.title)}-${item.id.slice(0, 6)}`,
      event_type_slug: parsed.event_type,
      category_slug: parsed.category ?? null,
      tags: parsed.tags,
      short_description: parsed.short_description ?? null,
      full_description: parsed.description ?? null,
      highlights: parsed.highlights,
      intended_audience: parsed.intended_audience ?? null,
      starts_at: parsed.starts_at,
      ends_at: parsed.ends_at ?? null,
      timezone: parsed.timezone,
      all_day: parsed.all_day,
      registration_deadline: parsed.registration_deadline ?? null,
      recurrence_info: parsed.recurrence_info ?? null,
      venue_name: parsed.venue?.name ?? null,
      address_line: parsed.venue?.address_line ?? null,
      locality: parsed.venue?.locality ?? null,
      city: parsed.venue?.city ?? null,
      state_region: parsed.venue?.state_region ?? null,
      postal_code: parsed.venue?.postal_code ?? null,
      country: parsed.venue?.country ?? "Australia",
      latitude: parsed.venue?.latitude ?? null,
      longitude: parsed.venue?.longitude ?? null,
      is_online: parsed.is_online,
      online_event_url: parsed.online_event_url ?? null,
      organizer_name: parsed.organizer?.name ?? null,
      related_business_id: parsed.organizer?.related_business_id ?? null,
      organizer_contact: parsed.organizer?.contact ?? null,
      organizer_website: parsed.organizer?.website ?? null,
      is_free: parsed.is_free ?? null,
      ticket_price: parsed.ticket_price ?? null,
      currency: parsed.currency,
      registration_url: parsed.registration_url ?? null,
      booking_info: parsed.booking_info ?? null,
      image_url: parsed.image_url ?? null,
      featured_media_id: parsed.featured_media_id ?? null,
      additional_media_ids: parsed.additional_media_ids,
      research_notes: parsed.research_notes ?? null,
      verified_at: now
    };
  } else if (expectedType === "business") {
    const parsed = businessSubmissionSchema.parse(rawInput);
    sources = buildSources(revId, parsed.sources, actor);
    submitImmediately = parsed.submit_immediately;
    submissionNotes = parsed.submission_notes ?? null;
    runId = parsed.run_id ?? null;
    newRevision.business_data = {
      business_name: parsed.business_name,
      slug: `${slugify(parsed.business_name)}-${item.id.slice(0, 6)}`,
      category_slug: parsed.category,
      subcategory_slug: parsed.subcategory ?? null,
      business_type: parsed.business_type ?? null,
      short_description: parsed.short_description ?? null,
      full_description: parsed.description ?? null,
      tags: parsed.tags,
      public_email: parsed.public_email ?? null,
      public_phone: parsed.public_phone ?? null,
      official_website: parsed.official_website ?? null,
      public_contact_name: parsed.public_contact_name ?? null,
      address_line_1: parsed.address_line_1 ?? null,
      address_line_2: parsed.address_line_2 ?? null,
      locality: parsed.locality ?? null,
      city: parsed.city ?? null,
      state_region: parsed.state_region ?? null,
      postal_code: parsed.postal_code ?? null,
      country: parsed.country ?? "Australia",
      latitude: parsed.latitude ?? null,
      longitude: parsed.longitude ?? null,
      operating_hours: parsed.operating_hours,
      temporary_closure_info: parsed.temporary_closure_info ?? null,
      business_status: parsed.business_status,
      facebook_url: parsed.facebook_url ?? null,
      instagram_url: parsed.instagram_url ?? null,
      linkedin_url: parsed.linkedin_url ?? null,
      other_urls: parsed.other_urls,
      logo_url: parsed.logo_url ?? null,
      cover_image_url: parsed.cover_image_url ?? null,
      logo_media_id: null,
      cover_media_id: null,
      gallery_media_ids: [],
      research_notes: parsed.research_notes ?? null,
      verified_at: now
    };
  } else {
    const parsed = offerSubmissionSchema.parse(rawInput);
    if (!parsed.business_id) throw new ValidationError("business_id is required.");
    sources = buildSources(revId, parsed.sources, actor);
    submitImmediately = parsed.submit_immediately;
    submissionNotes = parsed.submission_notes ?? null;
    runId = parsed.run_id ?? null;
    newRevision.offer_data = {
      business_content_item_id: parsed.business_id,
      title: parsed.title,
      slug: `${slugify(parsed.title)}-${item.id.slice(0, 6)}`,
      offer_type_slug: parsed.offer_type,
      category_slug: parsed.category ?? null,
      short_description: parsed.short_description ?? null,
      full_description: parsed.description ?? null,
      discount_type: parsed.discount_type ?? null,
      discount_value: parsed.discount_value ?? null,
      original_price: parsed.original_price ?? null,
      offer_price: parsed.offer_price ?? null,
      currency: parsed.currency,
      promo_code: parsed.promo_code ?? null,
      terms_and_conditions: parsed.terms_and_conditions ?? null,
      redemption_instructions: parsed.redemption_instructions ?? null,
      starts_at: parsed.starts_at ?? null,
      expires_at: parsed.expires_at ?? null,
      valid_days_hours: parsed.valid_days_hours ?? null,
      availability_notes: parsed.availability_notes ?? null,
      image_url: parsed.image_url ?? null,
      featured_media_id: null,
      supporting_media_ids: [],
      redemption_url: parsed.redemption_url ?? null,
      original_offer_url: parsed.original_offer_url ?? null,
      business_website: parsed.business_website ?? null,
      research_notes: parsed.research_notes ?? null,
      verified_at: now
    };
  }

  newRevision.sources = sources;
  newRevision.submission_notes = submissionNotes;
  newRevision.run_id = runId;

  store.state.revisions.push(newRevision);
  item.current_revision_id = revId;
  item.updated_at = now;

  recordAuditLog({
    actorType: actor.type,
    actorId: actor.id,
    actorLabel: actor.name,
    action: "content.revised",
    resourceType: item.content_type,
    resourceId: item.id,
    workflowId: w01.id,
    afterData: { revision_number: nextRevNumber }
  });

  if (submitImmediately) {
    assertValidReviewTransition(item.review_status, "submitted");
    await applySubmissionAndPolicy(item, newRevision, actor, onAutoApproved);
  } else if (item.review_status !== "draft") {
    item.review_status = "draft";
  }

  return enrichContentItem(item);
}

export async function submitExistingContentItem(
  contentItemId: string,
  actor: AuthenticatedActor,
  onAutoApproved?: (item: ContentItemRecord, revision: ContentRevisionRecord) => void
): Promise<EnrichedContentItem> {
  const store = getOpsStore();
  const item = store.state.contentItems.find((i) => i.id === contentItemId);
  if (!item) throw new NotFoundError("Content item not found.");

  assertValidReviewTransition(item.review_status, "submitted");
  const currentRev = store.state.revisions.find((r) => r.id === item.current_revision_id);
  if (!currentRev) throw new ValidationError("Content item has no current revision.");

  await applySubmissionAndPolicy(item, currentRev, actor, onAutoApproved);
  return enrichContentItem(item);
}
