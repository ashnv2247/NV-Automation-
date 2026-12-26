import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { createOrSyncReviewBatch } from "@/modules/human-review/review-batches.service";
import { listSocialMediaPosts } from "@/modules/human-review/social-media.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    requirePermission(actor, "social.read");

    const url = new URL(request.url);
    const assignedAgent = url.searchParams.get("assigned_agent") || undefined;
    const contentType = url.searchParams.get("content_type") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const data = await listSocialMediaPosts({ assignedAgent, contentType, status });
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const agentSocialActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("plan"),
    title: z.string().min(2),
    platform: z.enum(["Facebook", "Instagram"]),
    content_type: z.enum([
      "daily_planner",
      "budget_guide",
      "themed_guide",
      "weekend_planner",
      "local_offers",
      "featured_event",
      "business_spotlight",
      "magazine_promotion"
    ]),
    content_date: z.string(),
    assigned_agent: z.enum(["B2", "B3", "B4", "B5", "B6", "B7", "B8", "B9"]),
    source_records: z.array(z.record(z.unknown())).default([]),
    source_url: z.string().nullable().optional()
  }),
  z.object({
    action: z.literal("claim_preparation"),
    id: z.string().uuid()
  }),
  z.object({
    action: z.literal("submit_qa"),
    id: z.string().uuid(),
    title: z.string().optional(),
    caption: z.string(),
    hashtags: z.array(z.string()).default([]),
    media_urls: z.array(z.string()).default([]),
    preparation_draft: z.record(z.unknown())
  }),
  z.object({
    action: z.literal("record_qa"),
    id: z.string().uuid(),
    expected_version: z.number().int().nonnegative(),
    passed: z.boolean(),
    qa_score: z.number().int().min(0).max(100),
    qa_feedback: z.string()
  }),
  z.object({
    action: z.literal("coordinate_review_batch"),
    name: z.string().optional(),
    geographic_scope: z.string().optional(),
    mark_notification_sent: z.boolean().optional()
  })
]);

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const body = agentSocialActionSchema.parse(await parseJsonBody(request));
    const sb = getSupabaseAdmin();
    const nowIso = new Date().toISOString();

    if (body.action === "plan") {
      requirePermission(actor, "social.plan");
      const { data, error } = await sb
        .from("social_media_posts")
        .insert({
          title: body.title,
          platform: body.platform,
          content_type: body.content_type,
          content_date: body.content_date,
          assigned_agent: body.assigned_agent,
          source_records: body.source_records,
          source_url: body.source_url ?? null,
          preparation_status: "pending",
          status: "Pending Review",
          preparation_version: 0,
          created_by: actor.agent_code,
          updated_by: actor.agent_code
        })
        .select("*")
        .single();
      if (error) throw new ValidationError(error.message);
      return apiSuccess(data, 201, requestId);
    }

    if (body.action === "claim_preparation") {
      requirePermission(actor, "social.prepare");
      const { data, error } = await sb
        .from("social_media_posts")
        .update({
          preparation_status: "in_progress",
          updated_by: actor.agent_code
        })
        .eq("id", body.id)
        .in("preparation_status", ["pending", "needs_revision"])
        .select("*")
        .maybeSingle();
      if (error) throw new ValidationError(error.message);
      if (!data) {
        throw new ConflictError("Post is not available for preparation or was already claimed.");
      }
      return apiSuccess(data, 200, requestId);
    }

    if (body.action === "submit_qa") {
      requirePermission(actor, "social.prepare");
      const { data: existing } = await sb
        .from("social_media_posts")
        .select("id, preparation_version, preparation_status")
        .eq("id", body.id)
        .maybeSingle();
      if (!existing) throw new NotFoundError("Social media post not found.");

      const nextVersion = Number(existing.preparation_version ?? 0) + 1;
      const { data, error } = await sb
        .from("social_media_posts")
        .update({
          ...(body.title ? { title: body.title } : {}),
          caption: body.caption,
          hashtags: body.hashtags,
          media_urls: body.media_urls,
          preparation_draft: body.preparation_draft,
          preparation_version: nextVersion,
          preparation_status: "pending_qa",
          status: "Pending Review",
          prepared_at: nowIso,
          prepared_by: actor.agent_code,
          qa_completed_at: null,
          qa_completed_by: null,
          updated_by: actor.agent_code
        })
        .eq("id", body.id)
        .select("*")
        .single();
      if (error) throw new ValidationError(error.message);
      return apiSuccess(data, 200, requestId);
    }

    if (body.action === "record_qa") {
      requirePermission(actor, "social.qa");
      if (actor.permissions.includes("social.prepare")) {
        throw new ForbiddenError("Creation agents cannot approve their own QA.");
      }

      const { data: existing } = await sb
        .from("social_media_posts")
        .select("id, preparation_version, preparation_status")
        .eq("id", body.id)
        .maybeSingle();
      if (!existing) throw new NotFoundError("Social media post not found.");
      if (Number(existing.preparation_version ?? 0) !== body.expected_version) {
        throw new ConflictError("Stale QA version: post has been updated since QA started.");
      }

      const passed = body.passed && body.qa_score >= 95;
      const { data, error } = await sb
        .from("social_media_posts")
        .update({
          preparation_status: passed ? "ready" : "needs_revision",
          qa_score: body.qa_score,
          qa_feedback: body.qa_feedback,
          qa_completed_at: passed ? nowIso : null,
          qa_completed_by: passed ? actor.agent_code : null,
          updated_by: actor.agent_code
        })
        .eq("id", body.id)
        .eq("preparation_version", body.expected_version)
        .eq("preparation_status", "pending_qa")
        .select("*")
        .maybeSingle();
      if (error) throw new ValidationError(error.message);
      if (!data) throw new ConflictError("Post state changed concurrently during QA.");
      return apiSuccess(data, 200, requestId);
    }

    // coordinate_review_batch (B11)
    requirePermission(actor, "social.coordinate");
    const result = await createOrSyncReviewBatch({
      name: body.name,
      batch_type: "social_media",
      geographic_scope: body.geographic_scope,
      markNotificationSent: body.mark_notification_sent ?? true,
      actorLabel: actor.agent_code
    });
    return apiSuccess(result, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
