export type SocialMediaPlatform = "Facebook" | "Instagram";

export type SocialMediaStatus =
  | "Pending Review"
  | "Approved"
  | "Needs Revision"
  | "Rejected"
  | "Published";

export type SocialMediaPreparationStatus =
  | "pending"
  | "in_progress"
  | "pending_qa"
  | "needs_revision"
  | "ready"
  | "failed";

export type SocialMediaContentType =
  | "daily_planner"
  | "budget_guide"
  | "themed_guide"
  | "weekend_planner"
  | "local_offers"
  | "featured_event"
  | "business_spotlight"
  | "magazine_promotion";

export type BSeriesAgentCode =
  | "B1"
  | "B2"
  | "B3"
  | "B4"
  | "B5"
  | "B6"
  | "B7"
  | "B8"
  | "B9"
  | "B10"
  | "B11";

export type SocialMediaTemplateId = "T01" | "T02" | "T03" | "T04" | "T05" | "T06" | "T07" | "T08";

export interface SocialMediaContentTypeMeta {
  value: SocialMediaContentType;
  label: string;
  assignedAgent: BSeriesAgentCode;
  templateId: SocialMediaTemplateId;
}

export const SOCIAL_CONTENT_TYPE_META: Record<SocialMediaContentType, SocialMediaContentTypeMeta> = {
  daily_planner: {
    value: "daily_planner",
    label: "Daily Community Planner",
    assignedAgent: "B2",
    templateId: "T01"
  },
  budget_guide: {
    value: "budget_guide",
    label: "Budget Guide",
    assignedAgent: "B3",
    templateId: "T02"
  },
  themed_guide: {
    value: "themed_guide",
    label: "Themed Editorial Guide",
    assignedAgent: "B4",
    templateId: "T03"
  },
  weekend_planner: {
    value: "weekend_planner",
    label: "Weekend Planner",
    assignedAgent: "B5",
    templateId: "T04"
  },
  local_offers: {
    value: "local_offers",
    label: "Local Offers & Deals",
    assignedAgent: "B6",
    templateId: "T05"
  },
  featured_event: {
    value: "featured_event",
    label: "Featured Event",
    assignedAgent: "B7",
    templateId: "T06"
  },
  business_spotlight: {
    value: "business_spotlight",
    label: "Business Spotlight",
    assignedAgent: "B8",
    templateId: "T07"
  },
  magazine_promotion: {
    value: "magazine_promotion",
    label: "Magazine Promotion",
    assignedAgent: "B9",
    templateId: "T08"
  }
};

export const SOCIAL_CONTENT_TYPES = Object.values(SOCIAL_CONTENT_TYPE_META);

export interface SocialMediaSourceRecord {
  content_type: "event" | "business" | "offer" | "magazine";
  record_id: string;
  title?: string | null;
  published_url?: string | null;
  available?: boolean;
  event_date?: string | null;
}

export interface SocialMediaPreparationDraft {
  headline?: string | null;
  template_id?: string | null;
  html_content?: string | null;
  poster_urls?: string[];
  caption?: string | null;
  hashtags?: string[];
  design_notes?: string | null;
  editorial_notes?: string | null;
  qa_findings?: string[];
  rendered_at?: string | null;
  [key: string]: unknown;
}

export type SocialMediaWorkflowStage =
  | "planning"
  | "preparation"
  | "qa"
  | "human_review"
  | "ready_to_publish"
  | "published"
  | "archive";

export const NV_FACEBOOK_PAGE_URL =
  "https://www.facebook.com/people/Neighbourhood-Voice/61577637255454/";

export const NV_OFFICIAL_LOGO_URL =
  "https://www.neighbourhoodvoice.com.au/_next/image?url=%2Fnv-logo.png&w=1920&q=75";

export interface SocialMediaPost {
  id: string;
  title: string;
  caption: string;
  hashtags: string[];
  platform: SocialMediaPlatform;
  media_urls: string[];
  source_url: string | null;
  batch_id: string | null;
  status: SocialMediaStatus;
  review_feedback: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_url: string | null;
  published_at: string | null;
  content_type: SocialMediaContentType | null;
  content_date: string | null;
  assigned_agent: BSeriesAgentCode | null;
  source_records: SocialMediaSourceRecord[];
  preparation_status: SocialMediaPreparationStatus | null;
  preparation_draft: SocialMediaPreparationDraft | null;
  preparation_version: number;
  qa_score: number | null;
  qa_feedback: string | null;
  created_by: string | null;
  updated_by: string | null;
  prepared_at: string | null;
  prepared_by: string | null;
  qa_completed_at: string | null;
  qa_completed_by: string | null;
  created_at: string;
  updated_at: string;
}
