import { createClient } from "@supabase/supabase-js";
import { getOpsStore } from "@/lib/database/store";
import { AppError, NotFoundError } from "@/lib/errors";
import {
  claimPublicationJob,
  completePublicationJob,
  failPublicationJob,
  getEnrichedPublicationJob,
  startPublicationJob
} from "./publishing.service";
import { AuthenticatedActor, BusinessData, EventData, OfferData } from "@/types/domain";

export function isNvPublisherConfigured(): boolean {
  return Boolean(process.env.NV_SUPABASE_URL && process.env.NV_SUPABASE_SERVICE_ROLE_KEY);
}

function getNvClient() {
  const url = process.env.NV_SUPABASE_URL;
  const key = process.env.NV_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new AppError("NV_NOT_CONFIGURED", "NV_SUPABASE_URL and NV_SUPABASE_SERVICE_ROLE_KEY are not configured.", 500);
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const BIZ_CATEGORY_MAP: Record<string, string> = {
  hospitality: "eats",
  "home-trades": "tradies",
  "health-beauty": "wellness",
  "fitness-recreation": "wellness",
  retail: "retail",
  "professional-services": "professional-services"
};

const DEAL_TYPE_MAP: Record<string, string> = {
  "percentage-discount": "discount",
  "fixed-discount": "discount",
  "bundle-deal": "bundle",
  "free-trial": "freebie",
  "seasonal-special": "offer"
};

export async function publishJobToNeighbourhoodVoice(jobId: string) {
  const w04bAgent = getOpsStore().state.agents.find((a) => a.workflow_code === "W04B");
  if (!w04bAgent) throw new NotFoundError("W04B agent identity not found.");

  const agentActor: Extract<AuthenticatedActor, { type: "agent" }> = {
    type: "agent",
    id: w04bAgent.id,
    agent_code: w04bAgent.agent_code,
    name: w04bAgent.name,
    workflow_id: w04bAgent.workflow_id,
    workflow_code: "W04B",
    credential_id: "nv-auto-publisher",
    permissions: w04bAgent.permissions
  };

  claimPublicationJob(jobId, agentActor);
  startPublicationJob(jobId, agentActor);

  const enriched = getEnrichedPublicationJob(jobId);
  const nv = getNvClient();
  const nowIso = new Date().toISOString();

  try {
    if (enriched.content_type === "event") {
      const evt = enriched.content as unknown as EventData;
      const sourceUrl = enriched.sources[0]?.source_url ?? null;

      let suburbId: string | null = null;
      if (evt.locality) {
        const { data: sub } = await nv
          .from("suburbs")
          .select("id")
          .ilike("name", evt.locality)
          .maybeSingle();
        suburbId = sub?.id ?? null;
      }

      let catId: string | null = null;
      const catSlug = evt.category_slug || evt.event_type_slug;
      if (catSlug) {
        const { data: cat } = await nv
          .from("event_categories")
          .select("id")
          .eq("slug", catSlug)
          .maybeSingle();
        if (cat) {
          catId = cat.id;
        } else {
          const { data: fallbackCat } = await nv.from("event_categories").select("id").limit(1).maybeSingle();
          catId = fallbackCat?.id ?? null;
        }
      }

      const row = {
        slug: evt.slug,
        name: evt.title,
        description: evt.full_description ?? evt.short_description ?? null,
        suburb: evt.locality ?? null,
        suburb_id: suburbId,
        event_category_id: catId,
        venue_name: evt.venue_name ?? null,
        venue_address: evt.address_line ?? null,
        start_at: evt.starts_at,
        end_at: evt.ends_at ?? null,
        organiser_name: evt.organizer_name ?? null,
        entered_by: w04bAgent.agent_code,
        source: sourceUrl,
        tags: evt.tags ?? [],
        website_url: evt.organizer_website ?? evt.registration_url ?? sourceUrl,
        ticket_price_info: evt.is_free ? "Free" : evt.ticket_price != null ? `${evt.currency} ${evt.ticket_price}` : null,
        how_to_book: evt.booking_info ?? evt.registration_url ?? null,
        image_url: evt.image_url ?? null,
        members_only: false,
        status: "published",
        published_at: nowIso
      };

      const { data: saved, error } = await nv
        .from("events")
        .upsert(row, { onConflict: "slug" })
        .select("id, slug, published_at")
        .single();
      if (error) throw new Error(error.message);

      return await completePublicationJob(jobId, agentActor, {
        external_record_id: saved.id,
        published_url: `https://www.neighbourhoodvoice.com.au/events/${saved.slug}`,
        published_at: saved.published_at ?? nowIso,
        execution_notes: "Published event to live Neighbourhood Voice Supabase database."
      });
    }

    if (enriched.content_type === "business") {
      const biz = enriched.content as unknown as BusinessData;
      const mappedCatSlug = BIZ_CATEGORY_MAP[biz.category_slug] ?? biz.category_slug;

      let { data: cat } = await nv
        .from("business_categories")
        .select("id")
        .eq("slug", mappedCatSlug)
        .maybeSingle();
      if (!cat) {
        const { data: fallback } = await nv.from("business_categories").select("id").limit(1).maybeSingle();
        cat = fallback;
      }
      if (!cat) throw new Error("No business_categories found in Neighbourhood Voice database.");

      let suburbId: string | null = null;
      if (biz.locality) {
        const { data: sub } = await nv.from("suburbs").select("id").ilike("name", biz.locality).maybeSingle();
        suburbId = sub?.id ?? null;
      }

      const row = {
        slug: biz.slug,
        business_name: biz.business_name,
        business_category_id: cat.id,
        suburb_id: suburbId,
        contact_name: biz.public_contact_name ?? null,
        mobile: biz.public_phone ?? null,
        email: biz.public_email ?? null,
        website_url: biz.official_website ?? null,
        facebook_url: biz.facebook_url ?? null,
        instagram_url: biz.instagram_url ?? null,
        linkedin_url: biz.linkedin_url ?? null,
        address_line_1: biz.address_line_1 ?? null,
        address_line_2: biz.address_line_2 ?? null,
        description: biz.full_description ?? biz.short_description ?? null,
        logo_url: biz.logo_url ?? null,
        cover_image_url: biz.cover_image_url ?? null,
        tags: biz.tags ?? [],
        members_only: false,
        status: "published"
      };

      const { data: saved, error } = await nv
        .from("businesses")
        .upsert(row, { onConflict: "slug" })
        .select("id, slug")
        .single();
      if (error) throw new Error(error.message);

      return await completePublicationJob(jobId, agentActor, {
        external_record_id: saved.id,
        published_url: `https://www.neighbourhoodvoice.com.au/services/directory/${saved.slug}`,
        published_at: nowIso,
        execution_notes: "Published business profile to live Neighbourhood Voice Supabase database."
      });
    }

    // Offer -> deals table
    const offer = enriched.content as unknown as OfferData;
    const extBizId = enriched.dependencies?.business?.external_record_id;
    if (!extBizId) {
      throw new Error("Associated business has not been published to Neighbourhood Voice yet.");
    }

    const mappedDealSlug = DEAL_TYPE_MAP[offer.offer_type_slug] ?? "offer";
    const { data: dealType } = await nv.from("deal_types").select("id").eq("slug", mappedDealSlug).maybeSingle();

    const row = {
      business_id: extBizId,
      deal_type_id: dealType?.id ?? null,
      title: offer.title,
      slug: offer.slug,
      short_description: offer.short_description ?? null,
      description: offer.full_description ?? null,
      offer_text: offer.short_description ?? offer.title,
      coupon_code: offer.promo_code ?? null,
      start_at: offer.starts_at ?? null,
      expires_at: offer.expires_at ?? null,
      website_url: offer.redemption_url ?? offer.business_website ?? null,
      image_url: offer.image_url ?? null,
      members_only: false,
      status: "published",
      published_at: nowIso
    };

    const { data: saved, error } = await nv
      .from("deals")
      .upsert(row, { onConflict: "slug" })
      .select("id, slug, published_at")
      .single();
    if (error) throw new Error(error.message);

    return await completePublicationJob(jobId, agentActor, {
      external_record_id: saved.id,
      published_url: `https://www.neighbourhoodvoice.com.au/deals/${saved.slug}`,
      published_at: saved.published_at ?? nowIso,
      execution_notes: "Published offer/deal to live Neighbourhood Voice Supabase database."
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown NV publish error";
    await failPublicationJob(jobId, agentActor, {
      error_code: "NV_PUBLISH_ERROR",
      error_message: message,
      retryable: true,
      execution_notes: "Automatic NV Supabase publish failed."
    });
    throw new AppError("NV_PUBLISH_ERROR", message, 502);
  }
}
