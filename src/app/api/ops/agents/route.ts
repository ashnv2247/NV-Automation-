import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { AppError, ConflictError, NotFoundError } from "@/lib/errors";
import { generateAgentSecret } from "@/lib/security/crypto";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "agents.read");

    const sb = getSupabaseAdmin();
    const [agentsRes, credsRes, socialRes] = await Promise.all([
      sb.from("agents").select("*").order("agent_code", { ascending: true }),
      sb
        .from("agent_credentials")
        .select("id, agent_id, credential_prefix, name, revoked_at, last_used_at, expires_at, created_at")
        .order("created_at", { ascending: false }),
      sb.from("social_media_posts").select("assigned_agent, status").not("assigned_agent", "is", null)
    ]);

    if (agentsRes.error) throw new AppError("DB_ERROR", agentsRes.error.message, 500);
    if (credsRes.error) throw new AppError("DB_ERROR", credsRes.error.message, 500);

    const credsByAgent = new Map<string, Array<Record<string, unknown>>>();
    for (const c of (credsRes.data ?? []) as Array<Record<string, unknown>>) {
      const aId = String(c.agent_id);
      const list = credsByAgent.get(aId) ?? [];
      list.push(c);
      credsByAgent.set(aId, list);
    }

    const assignedCounts = new Map<string, number>();
    for (const row of (socialRes.data ?? []) as Array<{ assigned_agent: string | null; status: string }>) {
      if (row.assigned_agent && row.status !== "Rejected" && row.status !== "Published") {
        assignedCounts.set(row.assigned_agent, (assignedCounts.get(row.assigned_agent) ?? 0) + 1);
      }
    }

    const agents = ((agentsRes.data ?? []) as Array<Record<string, unknown>>).map((a) => ({
      ...a,
      credentials: credsByAgent.get(String(a.id)) ?? [],
      assigned_social_count: assignedCounts.get(String(a.agent_code)) ?? 0
    }));

    return apiSuccess({ agents }, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}

const agentActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register"),
    agent_code: z.string().min(2).max(40),
    name: z.string().min(2).max(120),
    description: z.string().optional(),
    provider: z.string().optional(),
    workflow_code: z.enum(["W01", "W04B", "B_SOCIAL"]),
    permissions: z.array(z.string())
  }),
  z.object({
    action: z.literal("create_credential"),
    agent_id: z.string().uuid(),
    name: z.string().min(2).max(120),
    expires_in_days: z.number().int().positive().optional().nullable()
  }),
  z.object({ action: z.literal("revoke_credential"), credential_id: z.string().uuid() }),
  z.object({ action: z.literal("set_status"), agent_id: z.string().uuid(), status: z.enum(["active", "disabled"]) })
]);

export async function POST(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "agents.manage");
    const body = agentActionSchema.parse(await parseJsonBody(request));
    const sb = getSupabaseAdmin();

    if (body.action === "register") {
      const { data: dup } = await sb
        .from("agents")
        .select("id")
        .eq("agent_code", body.agent_code)
        .maybeSingle();
      if (dup) throw new ConflictError(`Agent code ${body.agent_code} already exists.`);

      const { data, error } = await sb
        .from("agents")
        .insert({
          agent_code: body.agent_code,
          name: body.name,
          description: body.description ?? null,
          provider: body.provider ?? "Gemini",
          workflow_code: body.workflow_code,
          permissions: body.permissions,
          status: "active"
        })
        .select("*")
        .single();
      if (error) throw new AppError("DB_ERROR", error.message, 500);
      return apiSuccess(data, 201, requestId);
    }

    if (body.action === "create_credential") {
      const { data: agent } = await sb.from("agents").select("id").eq("id", body.agent_id).maybeSingle();
      if (!agent) throw new NotFoundError("Agent not found.");

      const { plainSecret, prefix, secretHash } = generateAgentSecret();
      const expiresAt = body.expires_in_days
        ? new Date(Date.now() + body.expires_in_days * 86400_000).toISOString()
        : null;

      const { data: credential, error } = await sb
        .from("agent_credentials")
        .insert({
          agent_id: body.agent_id,
          name: body.name,
          credential_prefix: prefix,
          secret_hash: secretHash,
          expires_at: expiresAt,
          created_by: actor.id
        })
        .select("id, agent_id, credential_prefix, name, expires_at, created_at")
        .single();
      if (error) throw new AppError("DB_ERROR", error.message, 500);
      return apiSuccess({ credential, plain_secret: plainSecret }, 201, requestId);
    }

    if (body.action === "revoke_credential") {
      const { error } = await sb
        .from("agent_credentials")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", body.credential_id);
      if (error) throw new AppError("DB_ERROR", error.message, 500);
      return apiSuccess({ revoked: true }, 200, requestId);
    }

    const { data, error } = await sb
      .from("agents")
      .update({ status: body.status })
      .eq("id", body.agent_id)
      .select("*")
      .single();
    if (error) throw new AppError("DB_ERROR", error.message, 500);
    return apiSuccess(data, 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
