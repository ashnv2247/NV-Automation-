import { z } from "zod";
import { validateExternalHttpUrl } from "@/lib/security/url";

const safeHttpUrlSchema = z
  .string()
  .url()
  .transform((val) => validateExternalHttpUrl(val));

export const sourceInputSchema = z.object({
  url: safeHttpUrlSchema,
  title: z.string().max(300).optional().nullable(),
  source_type: z
    .enum(["official_website", "social_media", "directory", "press_release", "manual_entry", "other"])
    .default("official_website"),
  publisher_name: z.string().max(200).optional().nullable(),
  published_at: z.string().datetime({ offset: true }).optional().nullable(),
  verification_notes: z.string().max(1000).optional().nullable()
});

export const eventSubmissionSchema = z
  .object({
    title: z.string().min(2).max(240),
    event_type: z.string().min(2).max(80),
    category: z.string().max(80).optional().nullable(),
    tags: z.array(z.string().max(50)).max(20).optional().default([]),
    short_description: z.string().max(600).optional().nullable(),
    description: z.string().max(10000).optional().nullable(),
    highlights: z.array(z.string().max(200)).max(15).optional().default([]),
    intended_audience: z.string().max(240).optional().nullable(),
    starts_at: z.string().datetime({ offset: true }),
    ends_at: z.string().datetime({ offset: true }).optional().nullable(),
    timezone: z.string().min(2).max(80).default("Australia/Melbourne"),
    all_day: z.boolean().optional().default(false),
    registration_deadline: z.string().datetime({ offset: true }).optional().nullable(),
    recurrence_info: z.string().max(300).optional().nullable(),
    venue: z
      .object({
        name: z.string().max(240).optional().nullable(),
        address_line: z.string().max(300).optional().nullable(),
        locality: z.string().max(120).optional().nullable(),
        city: z.string().max(120).optional().nullable(),
        state_region: z.string().max(120).optional().nullable(),
        postal_code: z.string().max(30).optional().nullable(),
        country: z.string().max(80).optional().default("Australia"),
        latitude: z.number().min(-90).max(90).optional().nullable(),
        longitude: z.number().min(-180).max(180).optional().nullable()
      })
      .optional(),
    is_online: z.boolean().optional().default(false),
    online_event_url: safeHttpUrlSchema.optional().nullable(),
    organizer: z
      .object({
        name: z.string().max(240).optional().nullable(),
        related_business_id: z.string().uuid().optional().nullable(),
        contact: z.string().max(240).optional().nullable(),
        website: safeHttpUrlSchema.optional().nullable()
      })
      .optional(),
    is_free: z.boolean().optional().nullable(),
    ticket_price: z.number().nonnegative().optional().nullable(),
    currency: z.string().max(10).optional().default("AUD"),
    registration_url: safeHttpUrlSchema.optional().nullable(),
    booking_info: z.string().max(1000).optional().nullable(),
    image_url: safeHttpUrlSchema.optional().nullable(),
    featured_media_id: z.string().uuid().optional().nullable(),
    additional_media_ids: z.array(z.string().uuid()).optional().default([]),
    sources: z.array(sourceInputSchema).optional().default([]),
    submission_notes: z.string().max(2000).optional().nullable(),
    research_notes: z.string().max(2000).optional().nullable(),
    run_id: z.string().uuid().optional().nullable(),
    submit_immediately: z.boolean().optional().default(true)
  })
  .refine(
    (data) => {
      if (!data.ends_at) return true;
      return new Date(data.ends_at).getTime() >= new Date(data.starts_at).getTime();
    },
    { message: "End date must not be earlier than start date.", path: ["ends_at"] }
  );

export const businessSubmissionSchema = z.object({
  business_name: z.string().min(2).max(240),
  category: z.string().min(2).max(80),
  subcategory: z.string().max(80).optional().nullable(),
  business_type: z.string().max(80).optional().nullable(),
  short_description: z.string().max(600).optional().nullable(),
  description: z.string().max(10000).optional().nullable(),
  tags: z.array(z.string().max(50)).max(20).optional().default([]),
  public_email: z.string().email().optional().nullable(),
  public_phone: z.string().max(50).optional().nullable(),
  official_website: safeHttpUrlSchema.optional().nullable(),
  public_contact_name: z.string().max(160).optional().nullable(),
  address_line_1: z.string().max(300).optional().nullable(),
  address_line_2: z.string().max(300).optional().nullable(),
  locality: z.string().max(120).optional().nullable(),
  city: z.string().max(120).optional().nullable(),
  state_region: z.string().max(120).optional().nullable(),
  postal_code: z.string().max(30).optional().nullable(),
  country: z.string().max(80).optional().default("Australia"),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  operating_hours: z.record(z.string()).optional().default({}),
  temporary_closure_info: z.string().max(500).optional().nullable(),
  business_status: z.enum(["operational", "temporarily_closed", "permanently_closed"]).optional().default("operational"),
  facebook_url: safeHttpUrlSchema.optional().nullable(),
  instagram_url: safeHttpUrlSchema.optional().nullable(),
  linkedin_url: safeHttpUrlSchema.optional().nullable(),
  other_urls: z.array(safeHttpUrlSchema).optional().default([]),
  logo_url: safeHttpUrlSchema.optional().nullable(),
  cover_image_url: safeHttpUrlSchema.optional().nullable(),
  sources: z.array(sourceInputSchema).optional().default([]),
  submission_notes: z.string().max(2000).optional().nullable(),
  research_notes: z.string().max(2000).optional().nullable(),
  run_id: z.string().uuid().optional().nullable(),
  submit_immediately: z.boolean().optional().default(true)
});

export const offerSubmissionSchema = z
  .object({
    business_id: z.string().uuid().optional(),
    business_client_ref: z.string().max(100).optional(),
    title: z.string().min(2).max(240),
    offer_type: z.string().min(2).max(80),
    category: z.string().max(80).optional().nullable(),
    short_description: z.string().max(600).optional().nullable(),
    description: z.string().max(10000).optional().nullable(),
    discount_type: z.string().max(60).optional().nullable(),
    discount_value: z.number().nonnegative().optional().nullable(),
    original_price: z.number().nonnegative().optional().nullable(),
    offer_price: z.number().nonnegative().optional().nullable(),
    currency: z.string().max(10).optional().default("AUD"),
    promo_code: z.string().max(80).optional().nullable(),
    terms_and_conditions: z.string().max(4000).optional().nullable(),
    redemption_instructions: z.string().max(2000).optional().nullable(),
    starts_at: z.string().datetime({ offset: true }).optional().nullable(),
    expires_at: z.string().datetime({ offset: true }).optional().nullable(),
    valid_days_hours: z.string().max(240).optional().nullable(),
    availability_notes: z.string().max(500).optional().nullable(),
    redemption_url: safeHttpUrlSchema.optional().nullable(),
    original_offer_url: safeHttpUrlSchema.optional().nullable(),
    business_website: safeHttpUrlSchema.optional().nullable(),
    image_url: safeHttpUrlSchema.optional().nullable(),
    sources: z.array(sourceInputSchema).optional().default([]),
    submission_notes: z.string().max(2000).optional().nullable(),
    research_notes: z.string().max(2000).optional().nullable(),
    run_id: z.string().uuid().optional().nullable(),
    submit_immediately: z.boolean().optional().default(true)
  })
  .refine(
    (data) => {
      if (!data.starts_at || !data.expires_at) return true;
      return new Date(data.expires_at).getTime() >= new Date(data.starts_at).getTime();
    },
    { message: "Offer expiry date must not be earlier than start date.", path: ["expires_at"] }
  );

export const duplicateCheckSchema = z.object({
  content_type: z.enum(["event", "business", "offer"]),
  title: z.string().min(1).max(240),
  website_url: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  starts_at: z.string().optional().nullable(),
  venue_name: z.string().optional().nullable(),
  business_id: z.string().uuid().optional().nullable(),
  promo_code: z.string().optional().nullable()
});

export const batchSubmissionSchema = z.object({
  run_id: z.string().uuid().optional().nullable(),
  businesses: z
    .array(
      z.object({
        client_ref: z.string().min(1).max(100),
        data: businessSubmissionSchema
      })
    )
    .optional()
    .default([]),
  events: z.array(eventSubmissionSchema).optional().default([]),
  offers: z.array(offerSubmissionSchema).optional().default([])
});
