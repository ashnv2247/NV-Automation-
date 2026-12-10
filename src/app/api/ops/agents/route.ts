import { z } from "zod";
import { apiError, apiSuccess, createRequestId, parseJsonBody } from "@/lib/api/response";
import {
  createAgentCredential,
  listAgentCredentials,
  listAgents,
  registerAgent,
  revokeAgentCredential,
  setAgentStatus
} from "@/modules/agents/agents.service";
import { getActiveHumanOperator } from "@/modules/auth/auth.service";
import { requirePermission } from "@/modules/permissions/permissions.service";
import { PermissionKey } from "@/types/domain";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    const actor = await getActiveHumanOperator(request);
    requirePermission(actor, "agents.read");
    const agents = listAgents().map((a) => ({
      ...a,
      credentials: listAgentCredentials(a.id)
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
    workflow_code: z.enum(["W01", "W04B"]),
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

    if (body.action === "register") {
      const agent = registerAgent(
        { ...body, permissions: body.permissions as PermissionKey[] },
        actor
      );
      return apiSuccess(agent, 201, requestId);
    }
    if (body.action === "create_credential") {
      const created = createAgentCredential(body, actor);
      return apiSuccess(created, 201, requestId);
    }
    if (body.action === "revoke_credential") {
      revokeAgentCredential(body.credential_id, actor);
      return apiSuccess({ revoked: true }, 200, requestId);
    }
    return apiSuccess(setAgentStatus(body.agent_id, body.status, actor), 200, requestId);
  } catch (err) {
    return apiError(err, requestId);
  }
}
