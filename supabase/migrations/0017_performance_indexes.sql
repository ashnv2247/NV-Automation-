-- ============================================================================
-- Migration 0017: Workload-Specific Performance Indexes (Non-Destructive)
-- Authoritative, idempotent B-tree & partial indexes for Hive Division A & B.
-- Apply during a low-traffic window via the designated migration owner.
-- Note: Remove TRANSACTION wrapper if converting to CREATE INDEX CONCURRENTLY.
-- ============================================================================

-- Division A: public.events
CREATE INDEX IF NOT EXISTS idx_events_status_updated_at
  ON public.events (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_events_batch_id
  ON public.events (batch_id)
  WHERE batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_events_published_eligible
  ON public.events (updated_at DESC)
  WHERE status = 'approved' AND is_published = true;

-- Division A: public.businesses
CREATE INDEX IF NOT EXISTS idx_businesses_status_updated_at
  ON public.businesses (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_businesses_batch_id
  ON public.businesses (batch_id)
  WHERE batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_businesses_published_eligible
  ON public.businesses (updated_at DESC)
  WHERE status = 'approved' AND is_published = true;

-- Division A: public.offers
CREATE INDEX IF NOT EXISTS idx_offers_status_updated_at
  ON public.offers (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_offers_batch_id
  ON public.offers (batch_id)
  WHERE batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_offers_published_eligible
  ON public.offers (updated_at DESC)
  WHERE status = 'approved' AND is_published = true;

-- Division A: public.magazines
CREATE INDEX IF NOT EXISTS idx_magazines_status_updated_at
  ON public.magazines (status, updated_at DESC);

-- Human Review batches & decisions
CREATE INDEX IF NOT EXISTS idx_review_batches_created_at
  ON public.review_batches (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_review_decisions_batch_id
  ON public.review_decisions (batch_id, content_type, record_id);

-- Division B: social_media schema
CREATE INDEX IF NOT EXISTS idx_divb_campaigns_status_updated
  ON social_media.campaigns (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_divb_runs_campaign_status
  ON social_media.campaign_runs (campaign_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_divb_posts_run_status
  ON social_media.posts (campaign_run_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_divb_posts_pending_review
  ON social_media.posts (updated_at DESC)
  WHERE status = 'pending_review';

CREATE INDEX IF NOT EXISTS idx_divb_newsletters_run_status
  ON social_media.newsletters (campaign_run_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_divb_activity_created_at
  ON social_media.activity_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_divb_activity_employee_created
  ON social_media.activity_logs (employee_id, created_at DESC)
  WHERE employee_id IS NOT NULL;
