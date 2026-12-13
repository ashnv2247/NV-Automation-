import { z } from "zod";

const optionalText = z.string().trim().max(5000).nullable().optional();
const optionalEmail = z.union([z.string().trim().email().max(320), z.literal(""), z.null()]).optional();
const id = z.string().uuid();

export const leadSchema = z.object({
  business_name: z.string().trim().min(1).max(300), contact_name: optionalText, contact_role: optionalText,
  email: optionalEmail, phone: optionalText, website_url: optionalText, category: optionalText,
  subcategory: optionalText, business_description: optionalText, address: optionalText,
  suburb: optionalText, city: optionalText, state: optionalText, postcode: optionalText,
  country: optionalText, source: optionalText, source_url: optionalText, source_reference: optionalText,
  source_metadata: z.record(z.unknown()).optional(), notes: optionalText,
  lead_status: z.enum(["new","researching","qualified","contacted","interested","not_interested","converted","invalid","archived"]).optional()
}).strict();

export const contactSchema = z.object({
  business_id: id.nullable().optional(), full_name: optionalText,
  display_name: z.string().trim().min(1).max(300), job_title: optionalText,
  email: z.string().trim().email().max(320), phone: optionalText,
  contact_type: z.enum(["person","organization"]).optional(),
  contact_status: z.enum(["active","inactive","archived"]).optional(),
  relationship_type: optionalText,
  newsletter_subscription_status: z.enum(["unknown","subscribed","unsubscribed"]).optional(),
  subscription_source: optionalText, preferred_contact_channel: optionalText, notes: optionalText
}).strict();

export const segmentSchema = z.object({
  segment_name: z.string().trim().min(1).max(200), segment_description: optionalText,
  segment_status: z.enum(["active","archived"]).optional(), segment_color: optionalText
}).strict();

export const templateSchema = z.object({
  template_name: z.string().trim().min(1).max(300), template_description: optionalText,
  template_category: optionalText, email_subject: optionalText,
  html_content: z.string().max(500_000).nullable().optional(),
  plain_text_content: z.string().max(500_000).nullable().optional(), preview_text: optionalText,
  email_template_status: z.enum(["draft","ready","archived"]).optional()
}).strict();

const campaignFields = z.object({
  campaign_name: z.string().trim().min(1).max(300), campaign_description: optionalText,
  campaign_objective: optionalText, campaign_instructions: optionalText,
  campaign_type: z.enum(["lead_outreach","business_engagement","newsletter","event_promotion","offer_collection","partnership","general"]).optional(),
  email_template_id: id.nullable().optional(), start_date: z.string().date().nullable().optional(),
  end_date: z.string().date().nullable().optional(), campaign_timezone: z.string().max(100).optional()
}).strict();
export const campaignSchema = campaignFields.refine(v => !v.start_date || !v.end_date || v.end_date >= v.start_date, "End date must be on or after start date");

export const suppressionSchema = z.object({
  email: z.string().trim().email().max(320),
  suppression_scope: z.enum(["all_email","newsletter","marketing_outreach"]),
  suppression_reason: z.enum(["unsubscribed","manual_exclusion","invalid_email","hard_bounce","complaint","other"]),
  suppression_source: optionalText, notes: optionalText
}).strict();

export const resourceSchema = z.enum(["leads","contacts","segments","templates","campaigns","suppressions"]);
export type Resource = z.infer<typeof resourceSchema>;

export const resourceConfig: Record<Resource, { table: string; status: string; name: string; read: string; write: string; schema: z.ZodTypeAny; patchSchema: z.ZodTypeAny; search: string[] }> = {
  leads: { table: "outreach_leads", status: "lead_status", name: "business_name", read: "leads.read", write: "leads.write", schema: leadSchema, patchSchema: leadSchema.partial(), search: ["business_name","contact_name","email"] },
  contacts: { table: "outreach_contacts", status: "contact_status", name: "display_name", read: "contacts.read", write: "contacts.write", schema: contactSchema, patchSchema: contactSchema.partial(), search: ["display_name","full_name","email"] },
  segments: { table: "outreach_segments", status: "segment_status", name: "segment_name", read: "segments.read", write: "segments.write", schema: segmentSchema, patchSchema: segmentSchema.partial(), search: ["segment_name","segment_description"] },
  templates: { table: "outreach_email_templates", status: "email_template_status", name: "template_name", read: "templates.read", write: "templates.write", schema: templateSchema, patchSchema: templateSchema.partial(), search: ["template_name","email_subject"] },
  campaigns: { table: "outreach_campaigns", status: "email_campaign_status", name: "campaign_name", read: "campaigns.read", write: "campaigns.write", schema: campaignSchema, patchSchema: campaignFields.partial(), search: ["campaign_name","campaign_description"] },
  suppressions: { table: "outreach_suppressions", status: "revoked_at", name: "email", read: "suppressions.read", write: "suppressions.write", schema: suppressionSchema, patchSchema: suppressionSchema.partial(), search: ["email"] }
};
