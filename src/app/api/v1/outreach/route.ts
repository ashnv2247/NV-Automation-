import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";
import { leadSchema } from "@/modules/outreach/schemas";
import { requirePermission } from "@/modules/permissions/permissions.service";

const CAMPAIGN_TRANSITIONS: Record<string, string[]> = {
  draft: ["cancelled", "archived"],
  ready: ["draft", "in_progress", "cancelled"],
  in_progress: ["paused", "completed", "cancelled"],
  paused: ["in_progress", "completed", "cancelled"],
  completed: ["archived"],
  cancelled: ["archived"],
  archived: []
};

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const url = new URL(request.url);
    const mode = url.searchParams.get("mode") ?? "campaigns";
    const sb = getSupabaseAdmin();

    if (mode === "audience") {
      requirePermission(actor, "events.read");
      const campaignId = z.string().uuid().parse(url.searchParams.get("campaign_id"));
      const { data, error } = await sb.rpc("outreach_campaign_audience", { p_campaign_id: campaignId });
      if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
      const recipients = data ?? [];
      const eligible = recipients.filter((r: { exclusion_reason?: string | null }) => !r.exclusion_reason);
      return apiSuccess(
        {
          campaign_id: campaignId,
          total: recipients.length,
          eligible_count: eligible.length,
          eligible_recipients: eligible,
          all_recipients: recipients
        },
        200,
        requestId
      );
    }

    if (mode === "leads") {
      requirePermission(actor, "events.read");
      const status = url.searchParams.get("status");
      let q = sb.from("outreach_leads").select("*").is("archived_at", null).order("created_at", { ascending: false }).limit(100);
      if (status) q = q.eq("lead_status", status);
      const { data, error } = await q;
      if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
      return apiSuccess({ items: data ?? [] }, 200, requestId);
    }

    if (mode === "suppressions") {
      requirePermission(actor, "events.read");
      const { data, error } = await sb.from("outreach_suppressions").select("*").is("revoked_at", null).limit(200);
      if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
      return apiSuccess({ items: data ?? [] }, 200, requestId);
    }

    // Default: list campaigns (defaulting to status=ready) along with their email template content
    requirePermission(actor, "events.read");
    const status = url.searchParams.get("status") ?? "ready";
    let q = sb
      .from("outreach_campaigns")
      .select("*, template:outreach_email_templates(*)")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(50);
    if (status !== "all") q = q.eq("email_campaign_status", status);
    const { data, error } = await q;
    if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
    return apiSuccess({ items: data ?? [] }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_campaign_status"),
    id: z.string().uuid(),
    status: z.enum(["in_progress", "paused", "completed", "cancelled"])
  }),
  z.object({
    action: z.literal("update_lead_status"),
    id: z.string().uuid(),
    lead_status: z.enum(["new", "researching", "qualified", "contacted", "interested", "not_interested", "converted", "invalid", "archived"]),
    notes: z.string().max(5000).optional()
  }),
  z.object({
    action: z.literal("create_lead"),
    data: leadSchema
  })
]);

async function handleWrite(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await authenticateAgentFromRequest(request);
    const body = patchSchema.parse(await parseJsonBody(request));
    const sb = getSupabaseAdmin();

    if (body.action === "update_campaign_status") {
      requirePermission(actor, "events.update");
      const { data: current, error: readErr } = await sb
        .from("outreach_campaigns")
        .select("email_campaign_status")
        .eq("id", body.id)
        .maybeSingle();
      if (readErr) throw new ValidationError(readErr.message);
      if (!current) throw new NotFoundError("Campaign not found.");
      if (!CAMPAIGN_TRANSITIONS[current.email_campaign_status]?.includes(body.status)) {
        throw new ValidationError(`Cannot transition campaign from '${current.email_campaign_status}' to '${body.status}'.`);
      }
      const { data, error } = await sb
        .from("outreach_campaigns")
        .update({ email_campaign_status: body.status })
        .eq("id", body.id)
        .select("*")
        .single();
      if (error) throw new ValidationError(error.message);
      return apiSuccess(data, 200, requestId);
    }

    if (body.action === "update_lead_status") {
      requirePermission(actor, "events.update");
      const patch: Record<string, unknown> = { lead_status: body.lead_status };
      if (body.notes !== undefined) patch.notes = body.notes;
      const { data, error } = await sb.from("outreach_leads").update(patch).eq("id", body.id).select("*").single();
      if (error) throw new ValidationError(error.message);
      return apiSuccess(data, 200, requestId);
    }

    requirePermission(actor, "events.create");
    const input = { ...body.data } as Record<string, unknown>;
    if (input.email === "") input.email = null;
    const { data, error } = await sb.from("outreach_leads").insert(input).select("*").single();
    if (error) throw new ValidationError(error.message);
    return apiSuccess(data, 201, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

export async function POST(request: Request) {
  return handleWrite(request);
}

export async function PATCH(request: Request) {
  return handleWrite(request);
}
