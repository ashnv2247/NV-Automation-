export type ReviewContentType = "event" | "business" | "offer" | "magazine" | "social_media";

export type BatchType = "daily_content" | "magazine" | "social_media";

export type BatchReviewStatus =
  | "awaiting_review"
  | "in_review"
  | "ready_to_publish"
  | "publishing"
  | "partially_published"
  | "completed"
  | "requires_attention"
  | "archived";

export type ReviewDecisionType = "approved" | "rejected" | "revision_requested" | "deferred";

export interface ReviewDecisionRecord {
  id: string;
  batch_id: string;
  content_type: ReviewContentType;
  record_id: string;
  decision: ReviewDecisionType;
  reviewed_version: number;
  reviewer_id: string | null;
  reviewer_name: string | null;
  rejection_reason: string | null;
  review_notes: string | null;
  reviewed_at: string;
  updated_at: string;
}

export interface QaSummary {
  status: string;
  score: number | null;
  reviewed_version: number | null;
  agent_id: string | null;
  checked_at: string | null;
  warnings: string[];
  required_corrections: string[];
  checks: Array<{ label: string; status: "passed" | "failed" | "not_verified"; note?: string }>;
}

export interface RecordEligibility {
  eligible_to_publish: boolean;
  qa_passed: boolean;
  stale_qa: boolean;
  stale_decision: boolean;
  expired: boolean;
  warnings: string[];
  errors: string[];
}

export interface HumanReviewItem {
  id: string;
  content_type: ReviewContentType;
  batch_id: string | null;
  batch_name: string | null;
  title: string;
  subtitle: string | null;
  description: string | null;
  short_description: string | null;
  category: string | null;
  suburb: string | null;
  image_url: string | null;
  stored_image_url: string | null;
  image_path: string | null;
  source_url: string | null;
  status: string;
  preparation_status: string;
  preparation_version: number;
  preparation_notes: string | null;
  prepared_at: string | null;
  prepared_by: string | null;
  is_published: boolean;
  published_url: string | null;
  published_at: string | null;
  last_publish_error: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  // Type-specific fields
  starts_at?: string | null;
  ends_at?: string | null;
  venue?: string | null;
  address?: string | null;
  organizer?: string | null;
  is_free?: boolean;
  ticket_price?: number | null;
  ticket_url?: string | null;
  booking_info?: string | null;
  phone?: string | null;
  email?: string | null;
  website_url?: string | null;
  operating_hours?: string | null;
  contact_name?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  linkedin_url?: string | null;
  business_id?: string | null;
  business_name?: string | null;
  discount_info?: string | null;
  offer_terms?: string | null;
  expires_at?: string | null;
  redemption_instructions?: string | null;
  edition_number?: number | null;
  month?: string | null;
  year?: number | null;
  feature?: string | null;
  pdf_url?: string | null;
  cover_image_url?: string | null;
  // Review & QA
  decision: ReviewDecisionRecord | null;
  qa: QaSummary;
  eligibility: RecordEligibility;
  original_snapshot: Record<string, unknown> | null;
  raw: Record<string, unknown>;
}

export interface ReviewBatchSummary {
  id: string;
  name: string;
  batch_type: BatchType;
  review_status: BatchReviewStatus;
  geographic_scope: string | null;
  qa_completed_at: string | null;
  notification_sent_at: string | null;
  completed_at: string | null;
  notes: string | null;
  created_by: string;
  completed_by: string | null;
  created_at: string;
  updated_at: string;
  counts: {
    total: number;
    events: number;
    businesses: number;
    offers: number;
    magazines: number;
    social_media: number;
    reviewed: number;
    approved: number;
    rejected: number;
    revision_requested: number;
    deferred: number;
    published: number;
    failed: number;
    remaining: number;
  };
  preview_images: string[];
}

export interface HumanReviewOverviewMetrics {
  batches_awaiting_review: number;
  items_awaiting_review: number;
  published_this_month: number;
  next_magazine_edition: string | null;
  unbatched_count: number;
}
