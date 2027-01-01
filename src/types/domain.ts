export type RoleName = "super_admin" | "operations_manager" | "reviewer" | "viewer";

export type PermissionKey =
  | "events.read"
  | "events.create"
  | "events.update"
  | "events.review"
  | "events.archive"
  | "businesses.read"
  | "businesses.create"
  | "businesses.update"
  | "businesses.review"
  | "businesses.archive"
  | "offers.read"
  | "offers.create"
  | "offers.update"
  | "offers.review"
  | "offers.archive"
  | "media.read"
  | "media.upload"
  | "publications.read"
  | "publications.claim"
  | "publications.report"
  | "publications.retry"
  | "agents.read"
  | "agents.manage"
  | "workflows.read"
  | "workflows.configure"
  | "audit.read"
  | "settings.manage"
  | "leads.read" | "leads.write" | "leads.import" | "leads.convert"
  | "contacts.read" | "contacts.write"
  | "segments.read" | "segments.write"
  | "templates.read" | "templates.write"
  | "campaigns.read" | "campaigns.write" | "campaigns.mark_ready" | "campaigns.change_execution_state"
  | "suppressions.read" | "suppressions.write"
  | "social_campaigns.read" | "social_campaigns.write" | "social_campaigns.run"
  | "social_content.read" | "social_content.review"
  | "social_newsletters.read" | "social_newsletters.review"
  | "social_employees.read"
  | "social_activity.read";

export type ContentType = "event" | "business" | "offer";

export type ReviewStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "changes_requested"
  | "approved"
  | "rejected"
  | "archived";

export type PublicationStatus =
  | "queued"
  | "claimed"
  | "publishing"
  | "published"
  | "failed"
  | "verification_required"
  | "cancelled";

export type PublicationApprovalStatus = "pending" | "approved" | "not_required" | "rejected";

export type AgentRunStatus = "started" | "in_progress" | "completed" | "failed" | "cancelled";

export type ActorType = "human" | "agent" | "system";

export interface RoleRecord {
  id: string;
  name: RoleName;
  display_name: string;
  description: string | null;
}

export interface ProfileRecord {
  id: string;
  auth_user_id: string | null;
  full_name: string;
  email: string;
  avatar_url: string | null;
  role_id: string;
  role_name: RoleName;
  status: "active" | "disabled";
  created_at: string;
  updated_at: string;
}

export interface WorkflowRecord {
  id: string;
  workflow_code: "W01" | "W04B";
  name: string;
  description: string | null;
  enabled: boolean;
  configuration: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface WorkflowApprovalPolicyRecord {
  id: string;
  workflow_id: string;
  content_type: ContentType;
  approval_required: boolean;
  separate_publication_approval: boolean;
  required_reviewer_role: RoleName;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentRecord {
  id: string;
  agent_code: string;
  name: string;
  description: string | null;
  provider: string;
  workflow_id: string;
  workflow_code: "W01" | "W04B";
  status: "active" | "disabled";
  permissions: PermissionKey[];
  last_seen_at: string | null;
  last_activity_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentCredentialRecord {
  id: string;
  agent_id: string;
  credential_prefix: string;
  secret_hash: string;
  name: string;
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface AgentRunRecord {
  id: string;
  agent_id: string;
  workflow_id: string;
  task_reference: string | null;
  instructions_summary: string | null;
  status: AgentRunStatus;
  records_created: number;
  records_updated: number;
  publication_results: unknown[];
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_type: ActorType;
  actor_id: string | null;
  actor_label: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  workflow_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  request_id: string | null;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  recipient_user_id: string | null;
  notification_type: string;
  title: string;
  message: string;
  resource_type: string | null;
  resource_id: string | null;
  action_url: string | null;
  read_at: string | null;
  email_status: "pending" | "sent" | "skipped" | "failed";
  created_at: string;
}

export interface LookupItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface ContentSourceRecord {
  id: string;
  content_revision_id: string;
  source_url: string;
  source_title: string | null;
  source_type: "official_website" | "social_media" | "directory" | "press_release" | "manual_entry" | "other";
  publisher_name: string | null;
  accessed_at: string;
  published_at: string | null;
  verification_status: "agent_reported" | "human_verified" | "uncertain";
  verification_notes: string | null;
  created_at: string;
}

export interface MediaAssetRecord {
  id: string;
  content_revision_id: string | null;
  file_name: string;
  mime_type: "image/jpeg" | "image/png" | "image/webp";
  storage_path: string;
  file_size: number;
  width: number | null;
  height: number | null;
  source_url: string | null;
  usage_rights: "authorized" | "creative_commons" | "owner_provided" | "editorial_fair_use" | "unknown";
  uploaded_by_agent_id: string | null;
  uploaded_by_user_id: string | null;
  upload_status: "pending" | "completed" | "failed";
  created_at: string;
}

export interface ContentReviewRecord {
  id: string;
  content_item_id: string;
  content_revision_id: string;
  decision: "under_review" | "approved" | "rejected" | "changes_requested" | "policy_auto_approved";
  reviewer_user_id: string | null;
  reviewer_name: string | null;
  is_policy_auto_approved: boolean;
  feedback: string | null;
  rejection_reason: string | null;
  created_at: string;
}

export interface EventData {
  title: string;
  slug: string;
  event_type_slug: string;
  category_slug: string | null;
  tags: string[];
  short_description: string | null;
  full_description: string | null;
  highlights: string[];
  intended_audience: string | null;
  starts_at: string;
  ends_at: string | null;
  timezone: string;
  all_day: boolean;
  registration_deadline: string | null;
  recurrence_info: string | null;
  venue_name: string | null;
  address_line: string | null;
  locality: string | null;
  city: string | null;
  state_region: string | null;
  postal_code: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  is_online: boolean;
  online_event_url: string | null;
  organizer_name: string | null;
  related_business_id: string | null;
  organizer_contact: string | null;
  organizer_website: string | null;
  is_free: boolean | null;
  ticket_price: number | null;
  currency: string;
  registration_url: string | null;
  booking_info: string | null;
  image_url?: string | null;
  featured_media_id: string | null;
  additional_media_ids: string[];
  research_notes: string | null;
  verified_at: string | null;
}

export interface BusinessData {
  business_name: string;
  slug: string;
  category_slug: string;
  subcategory_slug: string | null;
  business_type: string | null;
  short_description: string | null;
  full_description: string | null;
  tags: string[];
  public_email: string | null;
  public_phone: string | null;
  official_website: string | null;
  public_contact_name: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  locality: string | null;
  city: string | null;
  state_region: string | null;
  postal_code: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  operating_hours: Record<string, string>;
  temporary_closure_info: string | null;
  business_status: "operational" | "temporarily_closed" | "permanently_closed";
  facebook_url: string | null;
  instagram_url: string | null;
  linkedin_url: string | null;
  other_urls: string[];
  logo_url?: string | null;
  cover_image_url?: string | null;
  logo_media_id: string | null;
  cover_media_id: string | null;
  gallery_media_ids: string[];
  research_notes: string | null;
  verified_at: string | null;
}

export interface OfferData {
  business_content_item_id: string;
  title: string;
  slug: string;
  offer_type_slug: string;
  category_slug: string | null;
  short_description: string | null;
  full_description: string | null;
  discount_type: string | null;
  discount_value: number | null;
  original_price: number | null;
  offer_price: number | null;
  currency: string;
  promo_code: string | null;
  terms_and_conditions: string | null;
  redemption_instructions: string | null;
  starts_at: string | null;
  expires_at: string | null;
  valid_days_hours: string | null;
  availability_notes: string | null;
  image_url?: string | null;
  featured_media_id: string | null;
  supporting_media_ids: string[];
  redemption_url: string | null;
  original_offer_url: string | null;
  business_website: string | null;
  research_notes: string | null;
  verified_at: string | null;
}

export interface ContentRevisionRecord {
  id: string;
  content_item_id: string;
  revision_number: number;
  submitted_by_agent_id: string | null;
  submitted_by_user_id: string | null;
  run_id: string | null;
  submission_notes: string | null;
  validation_warnings: string[];
  duplicate_warnings: DuplicateCandidate[];
  event_data?: EventData;
  business_data?: BusinessData;
  offer_data?: OfferData;
  sources: ContentSourceRecord[];
  media: MediaAssetRecord[];
  created_at: string;
}

export interface ContentItemRecord {
  id: string;
  content_type: ContentType;
  current_revision_id: string | null;
  approved_revision_id: string | null;
  created_by_agent_id: string | null;
  created_by_user_id: string | null;
  review_status: ReviewStatus;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface DuplicateCandidate {
  content_item_id: string;
  content_type: ContentType;
  title: string;
  match_reason: string;
  confidence: "exact" | "high" | "possible";
  review_status: ReviewStatus;
  external_record_id?: string | null;
}

export interface PublicationDestinationRecord {
  id: string;
  destination_code: string;
  name: string;
  destination_type: "website" | "social" | "newsletter" | "magazine" | "email";
  enabled: boolean;
  configuration: Record<string, unknown>;
}

export interface PublicationJobRecord {
  id: string;
  content_item_id: string;
  content_revision_id: string;
  destination_id: string;
  operation_type: "create" | "update";
  status: PublicationStatus;
  priority: number;
  approval_status: PublicationApprovalStatus;
  approved_by_user_id: string | null;
  approved_at: string | null;
  claimed_by_agent_id: string | null;
  claimed_at: string | null;
  claim_expires_at: string | null;
  blocked_reason: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface PublicationAttemptRecord {
  id: string;
  publication_job_id: string;
  agent_id: string;
  run_id: string | null;
  attempt_number: number;
  status: "started" | "succeeded" | "failed" | "verification_required";
  started_at: string;
  finished_at: string | null;
  error_code: string | null;
  error_message: string | null;
  retryable: boolean;
  execution_notes: string | null;
  result_metadata: Record<string, unknown>;
}

export interface ExternalContentMappingRecord {
  id: string;
  content_item_id: string;
  destination_id: string;
  external_record_id: string;
  external_url: string | null;
  verified_by_user_id: string | null;
  verified_at: string | null;
  last_published_revision_id: string | null;
  first_published_at: string;
  last_published_at: string;
  created_at: string;
  updated_at: string;
}

export type AuthenticatedActor =
  | {
      type: "human";
      id: string;
      email: string;
      name: string;
      role: RoleName;
      permissions: PermissionKey[];
    }
  | {
      type: "agent";
      id: string;
      agent_code: string;
      name: string;
      workflow_id: string;
      workflow_code: "W01" | "W04B";
      credential_id: string;
      permissions: PermissionKey[];
    };
