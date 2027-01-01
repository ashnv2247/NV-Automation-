import { z } from "zod";

// ============================================================================
// Division B — Social Media & Content (6-Table Schema Contract)
// Single authoritative `status` column per entity.
// ============================================================================

export const DIVB_SCHEMA = "social_media" as const;
export const DIVB_TIMEZONE = "Australia/Sydney" as const;

export const CAMPAIGN_TYPES = ["social", "newsletter"] as const;
export type CampaignType = (typeof CAMPAIGN_TYPES)[number];

export const CAMPAIGN_PLATFORMS = ["facebook", "instagram", "newsletter"] as const;
export type CampaignPlatform = (typeof CAMPAIGN_PLATFORMS)[number];

export const CAMPAIGN_STATUSES = ["draft", "active", "paused", "archived"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_RUN_STATUSES = [
  "pending_planning",
  "planning",
  "insufficient_content",
  "pending_plan_review",
  "plan_needs_revision",
  "creating_content",
  "pending_content_review",
  "completed",
  "failed",
  "cancelled"
] as const;
export type CampaignRunStatus = (typeof CAMPAIGN_RUN_STATUSES)[number];

export const DELIVERABLE_STATUSES = [
  "pending",
  "preparing",
  "pending_review",
  "needs_revision",
  "approved",
  "published",
  "failed",
  "cancelled"
] as const;
export type DeliverableStatus = (typeof DELIVERABLE_STATUSES)[number];

export const DIVB_JOB_CODES = ["B1", "B2", "B3", "B4", "B5"] as const;
export type DivBJobCode = (typeof DIVB_JOB_CODES)[number];

export const SOURCE_TYPES = ["event", "business", "offer", "magazine"] as const;
export type DivBSourceType = (typeof SOURCE_TYPES)[number];

export const ACTIVITY_ENTITY_TYPES = [
  "campaign",
  "campaign_run",
  "post",
  "newsletter",
  "employee",
  "notification"
] as const;
export type ActivityEntityType = (typeof ACTIVITY_ENTITY_TYPES)[number];

export const ACTIVITY_STATUSES = ["info", "succeeded", "failed", "pending", "skipped"] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

export const RUN_ALLOWED_TRANSITIONS: Record<CampaignRunStatus, readonly CampaignRunStatus[]> = {
  pending_planning: ["planning", "cancelled"],
  planning: ["pending_plan_review", "insufficient_content", "failed", "pending_planning", "plan_needs_revision", "cancelled"],
  insufficient_content: ["plan_needs_revision", "cancelled"],
  pending_plan_review: ["creating_content", "plan_needs_revision", "cancelled"],
  plan_needs_revision: ["planning", "cancelled"],
  creating_content: ["pending_content_review", "completed", "failed", "cancelled"],
  pending_content_review: ["completed", "creating_content", "cancelled"],
  completed: ["pending_content_review"],
  failed: ["pending_planning", "plan_needs_revision", "creating_content", "cancelled"],
  cancelled: []
};

export const DELIVERABLE_ALLOWED_TRANSITIONS: Record<DeliverableStatus, readonly DeliverableStatus[]> = {
  pending: ["preparing", "cancelled"],
  preparing: ["pending_review", "failed", "pending", "needs_revision", "cancelled"],
  pending_review: ["approved", "needs_revision", "cancelled"],
  needs_revision: ["preparing", "cancelled"],
  approved: ["needs_revision", "published", "cancelled"],
  published: [],
  failed: ["pending", "needs_revision", "cancelled"],
  cancelled: []
};

export function isValidRunTransition(from: CampaignRunStatus, to: CampaignRunStatus): boolean {
  return RUN_ALLOWED_TRANSITIONS[from].includes(to);
}

export function isValidDeliverableTransition(from: DeliverableStatus, to: DeliverableStatus): boolean {
  return DELIVERABLE_ALLOWED_TRANSITIONS[from].includes(to);
}

export function isApprovedCurrentVersion(row: {
  status: DeliverableStatus;
  version: number;
  approved_version: number | null;
}): boolean {
  return row.status === "approved" && row.version > 0 && row.approved_version === row.version;
}

export function isRunPlanApproved(row: {
  status: CampaignRunStatus;
  plan_version: number;
  approved_plan_version: number | null;
}): boolean {
  return (
    (row.status === "creating_content" || row.status === "pending_content_review" || row.status === "completed") &&
    row.plan_version > 0 &&
    row.approved_plan_version === row.plan_version
  );
}

export function getDeliverableStatusLabel(status: DeliverableStatus): string {
  switch (status) {
    case "approved":
      return "Approved — Ready for Distribution";
    case "pending_review":
      return "Pending Review";
    case "needs_revision":
      return "Needs Revision";
    case "pending":
      return "Pending";
    case "preparing":
      return "Preparing";
    case "published":
      return "Published";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
  }
}

export function getRunStatusLabel(status: CampaignRunStatus): string {
  return status
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatSydneyDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const dt = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: DIVB_TIMEZONE
  });
}

export function formatSydneyDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const dt = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: DIVB_TIMEZONE
  });
}

export function isSafeHttpsUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

// ============================================================================
// JSONB Shape Interfaces
// ============================================================================

export interface CampaignDeliverableConfig {
  key: string;
  format:
    | "individual"
    | "themed_guide"
    | "weekend_planner"
    | "magazine_promotion"
    | "local_offers"
    | "featured_events"
    | "daily_planner"
    | "business_spotlight";
  quantity: number;
  theme?: string;
  template_id?: string | null;
  records_per_post?: { min: number; max: number };
  selection_mode?: "automatic" | "manual" | "hybrid";
  preferences?: Record<string, string | number | boolean | string[]>;
}

export interface CampaignRequirements {
  // Editorial planning fields (all optional for full legacy backward compatibility)
  content_mode?: "individual" | "curated" | "mixed";
  selection_mode?: "automatic" | "manual" | "hybrid";
  deliverables?: CampaignDeliverableConfig[];
  // Legacy individual-post fields (preserved unchanged)
  event_posts?: number;
  business_posts?: number;
  offer_posts?: number;
  newsletter_editions?: number;
  suburbs?: string[];
  tone?: string;
  target_audience?: string;
  allow_source_reuse?: boolean;
  exclusions?: string[];
  creative_requirements?: {
    image_required?: boolean;
    carousel_allowed?: boolean;
    notes?: string;
  };
  sections?: string[];
}

export interface SourceReference {
  source_type: DivBSourceType;
  source_id: string;
}

export interface PlanShortage {
  type: string;
  requested: number;
  available: number;
  note?: string;
}

export interface PlanDeliverable {
  id: string;
  type: string;
  title?: string;
  source_references: SourceReference[];
  platforms: CampaignPlatform[];
  creative_direction?: string;
  notes?: string;
}

export interface CampaignPlan {
  version: number;
  requested_total: number;
  allocated_total: number;
  summary?: string;
  shortages: PlanShortage[];
  deliverables: PlanDeliverable[];
  sections?: Array<{ type: string; heading: string; notes?: string }>;
}

export interface PlatformCaption {
  caption: string;
  hashtags?: string[];
  call_to_action?: string;
  destination_url?: string;
}

export interface MediaItem {
  public_id: string;
  url: string;
  type: "image" | "video";
  alt_text?: string;
  position: number;
  platforms?: CampaignPlatform[];
}

export interface NewsletterSection {
  type: string;
  heading: string;
  body?: string;
  items?: Array<Record<string, unknown>>;
}

export interface NewsletterContent {
  sections?: NewsletterSection[];
}

export function normalizeNewsletterSections(raw: unknown): NewsletterSection[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => {
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        return {
          type: typeof obj.type === "string" ? obj.type : `section_${idx + 1}`,
          heading:
            typeof obj.heading === "string"
              ? obj.heading
              : typeof obj.title === "string"
                ? obj.title
                : `Section ${idx + 1}`,
          body: typeof obj.body === "string" ? obj.body : undefined,
          items: Array.isArray(obj.items) ? (obj.items as Array<Record<string, unknown>>) : undefined
        };
      }
      return { type: `section_${idx + 1}`, heading: String(item) };
    });
  }
  if (typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>).map(([key, val]) => {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const obj = val as Record<string, unknown>;
        return {
          type: typeof obj.type === "string" ? obj.type : key,
          heading:
            typeof obj.heading === "string"
              ? obj.heading
              : typeof obj.title === "string"
                ? obj.title
                : key.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()),
          body: typeof obj.body === "string" ? obj.body : typeof obj.text === "string" ? obj.text : undefined,
          items: Array.isArray(obj.items) ? (obj.items as Array<Record<string, unknown>>) : undefined
        };
      }
      return {
        type: key,
        heading: key.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        body: typeof val === "string" ? val : undefined,
        items: Array.isArray(val) ? (val as Array<Record<string, unknown>>) : undefined
      };
    });
  }
  return [];
}

// ============================================================================
// Database Row Types (6 Core Tables + v_eligible_sources)
// ============================================================================

export interface DivBCampaignRecord {
  id: string;
  name: string;
  description: string | null;
  campaign_type: CampaignType;
  requirements: CampaignRequirements;
  platforms: CampaignPlatform[];
  instructions: string | null;
  status: CampaignStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DivBCampaignRunRecord {
  id: string;
  campaign_id: string;
  campaign_snapshot: {
    name: string;
    description?: string | null;
    campaign_type: CampaignType;
    requirements: CampaignRequirements;
    platforms: CampaignPlatform[];
    instructions?: string | null;
  };
  plan: CampaignPlan | null;
  plan_version: number;
  coverage_start: string;
  coverage_end: string;
  status: CampaignRunStatus;
  review_feedback: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  approved_plan_version: number | null;
  claimed_by: string | null;
  claim_token: string | null;
  lease_expires_at: string | null;
  attempt_count: number;
  next_retry_at: string | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DivBPostRecord {
  id: string;
  campaign_run_id: string;
  deliverable_key: string;
  plan_version: number;
  title: string | null;
  content_type: string;
  source_references: SourceReference[];
  captions: Partial<Record<"facebook" | "instagram", PlatformCaption>>;
  media: MediaItem[];
  hashtags: string[];
  status: DeliverableStatus;
  version: number;
  approved_version: number | null;
  review_feedback: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  claimed_by: string | null;
  claim_token: string | null;
  lease_expires_at: string | null;
  attempt_count: number;
  next_retry_at: string | null;
  error_message: string | null;
  scheduled_at: string | null;
  distribution: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface DivBNewsletterRecord {
  id: string;
  campaign_run_id: string;
  deliverable_key: string;
  plan_version: number;
  subject: string | null;
  preview_text: string | null;
  source_references: SourceReference[];
  content: NewsletterContent;
  media: MediaItem[];
  html_content: string | null;
  plain_text: string | null;
  audience_reference: string | null;
  status: DeliverableStatus;
  version: number;
  approved_version: number | null;
  review_feedback: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  claimed_by: string | null;
  claim_token: string | null;
  lease_expires_at: string | null;
  attempt_count: number;
  next_retry_at: string | null;
  error_message: string | null;
  distribution: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface DivBEmployeeRecord {
  id: string;
  name: string;
  role: string;
  avatar_url: string | null;
  description: string | null;
  assigned_jobs: DivBJobCode[];
  skills: Array<{ name: string; description?: string }>;
  gemini_job_references: Record<string, string>;
  status: "active" | "paused" | "disabled";
  created_at: string;
  updated_at: string;
}

export interface DivBActivityLogRecord {
  id: string;
  campaign_run_id: string | null;
  employee_id: string | null;
  actor_type: "human" | "agent" | "system";
  actor_id: string;
  job_code: DivBJobCode | null;
  action: string;
  entity_type: ActivityEntityType;
  entity_id: string;
  entity_version: number | null;
  execution_id: string | null;
  idempotency_key: string | null;
  status: ActivityStatus;
  details: Record<string, unknown>;
  created_at: string;
}

export interface DivBEligibleSourceRecord {
  source_type: DivBSourceType;
  source_id: string;
  title: string;
  summary: string | null;
  category: string | null;
  suburb: string | null;
  relevant_start_at: string | null;
  relevant_end_at: string | null;
  published_url: string | null;
  image_url: string | null;
  tags: string[];
  updated_at: string;
}

// ============================================================================
// Zod Validation Schemas
// ============================================================================

export const sourceReferenceSchema = z.object({
  source_type: z.enum(SOURCE_TYPES),
  source_id: z.string().uuid()
});

export const mediaItemSchema = z.object({
  public_id: z.string().min(1).max(300),
  url: z.string().url().refine((u) => u.startsWith("https://"), "Media URL must use HTTPS."),
  type: z.enum(["image", "video"]).default("image"),
  alt_text: z.string().max(500).optional(),
  position: z.number().int().min(1).default(1),
  platforms: z.array(z.enum(CAMPAIGN_PLATFORMS)).optional()
});

export const campaignDeliverableConfigSchema = z.object({
  key: z.string().trim().min(1).max(80),
  format: z.enum([
    "individual",
    "themed_guide",
    "weekend_planner",
    "magazine_promotion",
    "local_offers",
    "featured_events",
    "daily_planner",
    "business_spotlight"
  ]),
  quantity: z.number().int().min(1).max(20),
  theme: z.string().trim().max(240).optional(),
  template_id: z.string().trim().max(20).nullable().optional(),
  records_per_post: z
    .object({
      min: z.number().int().min(1).max(20),
      max: z.number().int().min(1).max(20)
    })
    .optional(),
  selection_mode: z.enum(["automatic", "manual", "hybrid"]).optional(),
  preferences: z.record(z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])).optional()
});

export const campaignRequirementsSchema = z.object({
  content_mode: z.enum(["individual", "curated", "mixed"]).optional(),
  selection_mode: z.enum(["automatic", "manual", "hybrid"]).optional(),
  deliverables: z.array(campaignDeliverableConfigSchema).max(20).optional(),
  event_posts: z.number().int().min(0).max(50).optional(),
  business_posts: z.number().int().min(0).max(50).optional(),
  offer_posts: z.number().int().min(0).max(50).optional(),
  newsletter_editions: z.number().int().min(0).max(10).optional(),
  suburbs: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  tone: z.string().trim().max(300).optional(),
  target_audience: z.string().trim().max(300).optional(),
  allow_source_reuse: z.boolean().optional(),
  exclusions: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  creative_requirements: z
    .object({
      image_required: z.boolean().optional(),
      carousel_allowed: z.boolean().optional(),
      notes: z.string().max(500).optional()
    })
    .optional(),
  sections: z.array(z.string().trim().min(1).max(80)).max(20).optional()
});

export const createCampaignSchema = z.object({
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(1000).optional().nullable(),
  campaign_type: z.enum(CAMPAIGN_TYPES),
  requirements: campaignRequirementsSchema.default({}),
  platforms: z.array(z.enum(CAMPAIGN_PLATFORMS)).min(1),
  instructions: z.string().trim().max(4000).optional().nullable(),
  status: z.enum(["draft", "active"]).default("draft")
});

export const updateCampaignSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  requirements: campaignRequirementsSchema.optional(),
  platforms: z.array(z.enum(CAMPAIGN_PLATFORMS)).min(1).optional(),
  instructions: z.string().trim().max(4000).optional().nullable(),
  status: z.enum(CAMPAIGN_STATUSES).optional()
});

export const startCampaignRunSchema = z
  .object({
    coverage_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD."),
    coverage_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
  })
  .refine((v) => v.coverage_end >= v.coverage_start, {
    message: "Coverage end date must be on or after coverage start date.",
    path: ["coverage_end"]
  });

export const reviewDecisionSchema = z
  .object({
    expected_version: z.number().int().positive(),
    decision: z.enum(["approved", "changes_requested"]),
    feedback: z.string().trim().max(2000).optional().nullable(),
    idempotency_key: z.string().trim().min(4).max(200).optional()
  })
  .refine(
    (v) => v.decision !== "changes_requested" || Boolean(v.feedback && v.feedback.trim().length > 0),
    {
      message: "Feedback is required when requesting revisions.",
      path: ["feedback"]
    }
  );

export const planSubmissionSchema = z.object({
  run_id: z.string().uuid(),
  claim_token: z.string().uuid(),
  job_code: z.enum(["B1", "B4"]),
  execution_id: z.string().trim().max(200).optional(),
  idempotency_key: z.string().trim().max(200).optional(),
  shortages_found: z.boolean().default(false),
  plan: z.object({
    requested_total: z.number().int().min(0),
    allocated_total: z.number().int().min(0),
    summary: z.string().max(4000).optional(),
    shortages: z
      .array(
        z.object({
          type: z.string().min(1),
          requested: z.number().int().min(0),
          available: z.number().int().min(0),
          note: z.string().max(500).optional()
        })
      )
      .default([]),
    deliverables: z.array(
      z.object({
        id: z.string().min(1).max(120),
        type: z.string().min(1).max(80),
        title: z.string().max(200).optional(),
        source_references: z.array(sourceReferenceSchema).default([]),
        platforms: z.array(z.enum(CAMPAIGN_PLATFORMS)).default([]),
        creative_direction: z.string().max(1000).optional(),
        notes: z.string().max(1000).optional()
      })
    ),
    sections: z
      .array(z.object({ type: z.string().min(1), heading: z.string().min(1), notes: z.string().optional() }))
      .optional()
  })
});

export const postSubmissionSchema = z.object({
  post_id: z.string().uuid(),
  claim_token: z.string().uuid(),
  job_code: z.enum(["B2", "B3"]),
  execution_id: z.string().trim().max(200).optional(),
  idempotency_key: z.string().trim().max(200).optional(),
  payload: z.object({
    title: z.string().trim().min(1).max(200),
    captions: z
      .object({
        facebook: z
          .object({
            caption: z.string().min(1).max(5000),
            hashtags: z.array(z.string()).optional(),
            call_to_action: z.string().optional(),
            destination_url: z.string().url().optional()
          })
          .optional(),
        instagram: z
          .object({
            caption: z.string().min(1).max(3000),
            hashtags: z.array(z.string()).optional(),
            call_to_action: z.string().optional(),
            destination_url: z.string().url().optional()
          })
          .optional()
      })
      .default({}),
    media: z.array(mediaItemSchema).default([]),
    hashtags: z.array(z.string().trim().min(1).max(80)).default([]),
    source_references: z.array(sourceReferenceSchema).optional()
  })
});

export const newsletterSubmissionSchema = z.object({
  newsletter_id: z.string().uuid(),
  claim_token: z.string().uuid(),
  execution_id: z.string().trim().max(200).optional(),
  idempotency_key: z.string().trim().max(200).optional(),
  payload: z.object({
    subject: z.string().trim().min(1).max(200),
    preview_text: z.string().trim().max(300).optional(),
    content: z.object({
      sections: z
        .array(
          z.object({
            type: z.string().min(1),
            heading: z.string().min(1),
            body: z.string().optional(),
            items: z.array(z.record(z.unknown())).optional()
          })
        )
        .default([])
    }),
    media: z.array(mediaItemSchema).default([]),
    html_content: z.string().max(200_000).optional(),
    plain_text: z.string().max(100_000).optional(),
    audience_reference: z.string().max(200).optional(),
    source_references: z.array(sourceReferenceSchema).optional()
  })
});

export const notificationStatusSchema = z.object({
  idempotency_key: z.string().trim().min(4).max(200),
  campaign_run_id: z.string().uuid().optional().nullable(),
  entity_id: z.string().uuid(),
  job_code: z.enum(DIVB_JOB_CODES).optional(),
  status: z.enum(["sent", "failed"]),
  provider_message_id: z.string().max(200).optional(),
  thread_id: z.string().max(200).optional(),
  error_message: z.string().max(1000).optional()
});

export function countRequestedDeliverables(
  campaignType: CampaignType,
  req: CampaignRequirements
): number {
  if (campaignType === "newsletter") {
    return req.newsletter_editions && req.newsletter_editions > 0 ? req.newsletter_editions : 1;
  }
  if (req.deliverables && req.deliverables.length > 0) {
    return req.deliverables.reduce((sum, d) => sum + (d.quantity ?? 0), 0);
  }
  return (req.event_posts ?? 0) + (req.business_posts ?? 0) + (req.offer_posts ?? 0);
}
