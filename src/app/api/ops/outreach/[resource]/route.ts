import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { AppError, NotFoundError, ValidationError } from "@/lib/errors";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { resourceConfig, resourceSchema } from "@/modules/outreach/schemas";
import { PermissionKey } from "@/types/domain";

type Context = { params: Promise<{ resource: string }> };
async function config(context: Context) {
  const { resource } = await context.params;
  return resourceConfig[resourceSchema.parse(resource)];
}

export async function GET(request: Request, context: Context) {
  const requestId = createRequestId();
  try {
    const cfg = await config(context);
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, cfg.read as PermissionKey);
    const params = new URL(request.url).searchParams;
    const client = await getSupabaseUserClient();
    const recordId = params.get("id");
    if (recordId) {
      z.string().uuid().parse(recordId);
      const { data, error } = await client.from(cfg.table).select("*").eq("id", recordId).maybeSingle();
      if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
      if (!data) throw new NotFoundError();
      return apiSuccess(data, 200, requestId);
    }
    const page = Math.max(1, Math.min(100000, Number(params.get("page") || 1) || 1));
    const pageSize = Math.max(1, Math.min(100, Number(params.get("page_size") || 25) || 25));
    const search = (params.get("search") ?? "").trim().slice(0, 120);
    const status = params.get("status");
    let query = client.from(cfg.table).select("*", { count: "exact" }).order("created_at", { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
    if (cfg.table !== "outreach_suppressions") query = query.is("archived_at", null);
    if (status && cfg.table !== "outreach_suppressions") query = query.eq(cfg.status, status);
    if (search) {
      const safe = search.replace(/[(),.%]/g, " ");
      query = query.or(cfg.search.map(column => `${column}.ilike.%${safe}%`).join(","));
    }
    const { data, count, error } = await query;
    if (error) throw new AppError("DATABASE_ERROR", error.message, 500);
    return apiSuccess({ items: data ?? [], total: count ?? 0, page, page_size: pageSize }, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}

export async function POST(request: Request, context: Context) {
  const requestId = createRequestId();
  try {
    const cfg = await config(context);
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, cfg.write as PermissionKey);
    const input = cfg.schema.parse(await parseJsonBody(request)) as Record<string, unknown>;
    if (cfg.table === "outreach_leads" && input.email === "") input.email = null;
    const { data, error } = await (await getSupabaseUserClient()).from(cfg.table).insert({ ...input, created_by: actor.id }).select("*").single();
    if (error) throw new ValidationError(error.message);
    return apiSuccess(data, 201, requestId);
  } catch (error) { return apiError(error, requestId); }
}

const updateBody = z.object({ id: z.string().uuid(), patch: z.record(z.unknown()) });
export async function PATCH(request: Request, context: Context) {
  const requestId = createRequestId();
  try {
    const cfg = await config(context);
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, cfg.write as PermissionKey);
    const body = updateBody.parse(await parseJsonBody(request));
    const client = await getSupabaseUserClient();
    const { data: existing, error: readError } = await client.from(cfg.table).select("*").eq("id", body.id).maybeSingle();
    if (readError) throw new AppError("DATABASE_ERROR", readError.message, 500);
    if (!existing) throw new NotFoundError();
    if (cfg.table === "outreach_campaigns" && existing.email_campaign_status !== "draft") throw new ValidationError("Return the campaign to draft before editing.");
    const patch = cfg.patchSchema.parse(body.patch) as Record<string, unknown>;
    if (cfg.table === "outreach_campaigns") {
      const start = (patch.start_date !== undefined ? patch.start_date : existing.start_date) as string | null;
      const end = (patch.end_date !== undefined ? patch.end_date : existing.end_date) as string | null;
      if (start && end && end < start) throw new ValidationError("End date must be on or after start date.");
    }
    if (cfg.table === "outreach_leads" && patch.email === "") patch.email = null;
    if (cfg.table === "outreach_email_templates") patch.template_version = (existing.template_version as number) + 1;
    if (cfg.table === "outreach_campaigns" || cfg.table === "outreach_email_templates") patch.updated_by = actor.id;
    const { data, error } = await client.from(cfg.table).update(patch).eq("id", body.id).select("*").single();
    if (error) throw new ValidationError(error.message);
    return apiSuccess(data, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}

export async function DELETE(request: Request, context: Context) {
  const requestId = createRequestId();
  try {
    const cfg = await config(context);
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, cfg.write as PermissionKey);
    const { id } = z.object({ id: z.string().uuid() }).parse(await parseJsonBody(request));
    if (cfg.table === "outreach_suppressions") throw new ValidationError("Suppressions must be revoked through an explicit review operation.");
    if (cfg.table === "outreach_campaigns") {
      const { data: campaign } = await (await getSupabaseUserClient()).from(cfg.table).select("email_campaign_status").eq("id", id).maybeSingle();
      if (campaign && campaign.email_campaign_status !== "draft") throw new ValidationError("Only draft campaigns can be archived here.");
    }
    const { data, error } = await (await getSupabaseUserClient()).from(cfg.table).update({ archived_at: new Date().toISOString(), [cfg.status]: "archived" }).eq("id", id).select("*").single();
    if (error) throw new ValidationError(error.message);
    return apiSuccess(data, 200, requestId);
  } catch (error) { return apiError(error, requestId); }
}
