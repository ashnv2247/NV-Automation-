export type SocialMediaPlatform = "Facebook" | "Instagram";

export type SocialMediaStatus =
  | "Pending Review"
  | "Approved"
  | "Needs Revision"
  | "Rejected"
  | "Published";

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
  created_at: string;
  updated_at: string;
}
