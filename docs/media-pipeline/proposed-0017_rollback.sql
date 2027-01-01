-- ============================================================================
-- ROLLBACK & VERBATIM BACKUP FOR PROPOSED MIGRATION 0017
-- Captured live from nvAutomaiton (ycufxocevruavnwxfzvy) on 2026-12-30
-- ============================================================================
-- WARNING: `public.enqueue_media_upload_job()` references `public.canonical_assets`
-- and `public.media_upload_jobs`, which were already dropped in migration 0011.
-- Restoring these objects will restore the broken pre-0017 state (42P01 errors on
-- external INSERT / image_url UPDATE / DELETE) unless those tables also exist.
-- Do NOT run unless intentionally rolling back for forensic comparison.
-- ============================================================================

begin;

create or replace function public.enqueue_media_upload_job()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_content_type text;
  v_source_url text;
  v_source_hash text;
  v_version integer;
  v_has_matching_asset boolean := false;
  v_job_id uuid;
  v_webhook_url text;
  v_webhook_secret text;
begin
  v_content_type := case tg_table_name
    when 'events' then 'event'
    when 'businesses' then 'business'
    when 'offers' then 'offer'
    else null
  end;
  if v_content_type is null then
    return coalesce(new, old);
  end if;

  -- On DELETE, cancel any pending/retryable jobs for this record
  if tg_op = 'DELETE' then
    update public.media_upload_jobs
       set status = 'cancelled',
           last_error = 'Canonical record deleted before processing.',
           locked_at = null,
           locked_by = null
     where content_type = v_content_type
       and record_id = old.id
       and status in ('pending', 'retry_scheduled');
    return old;
  end if;

  -- On UPDATE, only react when image_url itself actually changes (prevents recursive loops)
  if tg_op = 'UPDATE' then
    if new.image_url is not distinct from old.image_url then
      return new;
    end if;
  end if;

  v_source_url := nullif(trim(coalesce(new.image_url, '')), '');
  if v_source_url is null then
    return new;
  end if;

  -- Basic HTTP/HTTPS eligibility check
  if v_source_url !~* '^https?://' then
    return new;
  end if;

  -- Skip if image_url is already the permanent Cloudinary URL stored on this record
  if new.permanent_image_url is not null
     and trim(new.permanent_image_url) = v_source_url
     and new.image_storage_provider = 'cloudinary' then
    return new;
  end if;

  v_source_hash := encode(digest(v_source_url, 'sha256'), 'hex');
  v_version := coalesce(new.preparation_version, 0);

  -- Check if this record already has an active verified Cloudinary asset for this exact source_url_hash
  select exists (
    select 1
      from public.canonical_assets ca
     where ca.content_type = v_content_type
       and ca.record_id = new.id
       and ca.lifecycle_status = 'active'
       and ca.storage_provider = 'cloudinary'
       and (ca.source_url_hash = v_source_hash or ca.source_url = v_source_url)
  ) into v_has_matching_asset;

  if v_has_matching_asset and new.permanent_image_url is not null then
    return new;
  end if;

  -- Cancel obsolete queued jobs for older URLs on this record
  update public.media_upload_jobs
     set status = 'cancelled',
         last_error = 'Superseded by updated image_url.',
         locked_at = null,
         locked_by = null
   where content_type = v_content_type
     and record_id = new.id
     and source_field = 'image_url'
     and source_url_hash <> v_source_hash
     and status in ('pending', 'retry_scheduled');

  insert into public.media_upload_jobs (
    record_id,
    content_type,
    source_field,
    source_url,
    source_url_hash,
    source_version,
    status,
    next_retry_at
  )
  values (
    new.id,
    v_content_type,
    'image_url',
    v_source_url,
    v_source_hash,
    v_version,
    'pending',
    now()
  )
  on conflict (content_type, record_id, source_field, source_url_hash, source_version)
  where status in ('pending', 'processing', 'retry_scheduled')
  do nothing
  returning id into v_job_id;

  -- Best-effort asynchronous Edge Function invocation via pg_net (never blocks transaction)
  if v_job_id is not null then
    begin
      select decrypted_secret into v_webhook_url
        from vault.decrypted_secrets
       where name = 'media_edge_function_url'
       limit 1;
      select decrypted_secret into v_webhook_secret
        from vault.decrypted_secrets
       where name = 'media_worker_secret'
       limit 1;
      if v_webhook_url is not null and v_webhook_secret is not null then
        perform net.http_post(
          url := v_webhook_url,
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_webhook_secret
          ),
          body := jsonb_build_object('job_id', v_job_id, 'trigger', 'pg_net')
        );
      end if;
    exception when others then
      -- Cron recovery will pick up pending jobs if immediate webhook dispatch is unavailable
      null;
    end;
  end if;

  return new;
end;
$function$;

CREATE TRIGGER trg_businesses_enqueue_media AFTER INSERT OR DELETE OR UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION enqueue_media_upload_job();
CREATE TRIGGER trg_events_enqueue_media AFTER INSERT OR DELETE OR UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION enqueue_media_upload_job();
CREATE TRIGGER trg_offers_enqueue_media AFTER INSERT OR DELETE OR UPDATE ON public.offers FOR EACH ROW EXECUTE FUNCTION enqueue_media_upload_job();

commit;
