import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { getOpsStore } from "@/lib/database/store";
import { ROLE_PERMISSION_MAP } from "@/lib/database/seed-data";
import { UnauthorizedError } from "@/lib/errors";
import { hashAgentSecret } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { AuthenticatedActor, PermissionKey, RoleName } from "@/types/domain";

/**
 * Authenticates an external AI agent using Bearer machine credentials.
 * Never allows hardcoded bypasses or human session impersonation.
 */
export function authenticateAgentBearerHeader(authHeader: string | null): Extract<AuthenticatedActor, { type: "agent" }> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new UnauthorizedError("MISSING_CREDENTIALS", "Authorization: Bearer <agent_api_key> header is required.");
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new UnauthorizedError("MISSING_CREDENTIALS", "Agent API key is empty.");
  }

  const store = getOpsStore();
  const tokenHash = hashAgentSecret(token);
  const credential = store.state.agentCredentials.find((c) => c.secret_hash === tokenHash);

  if (!credential) {
    throw new UnauthorizedError("INVALID_CREDENTIALS", "The provided agent API key is invalid.");
  }

  if (credential.revoked_at) {
    throw new UnauthorizedError("REVOKED_CREDENTIALS", "This agent API key has been revoked.");
  }

  if (credential.expires_at && new Date(credential.expires_at).getTime() <= Date.now()) {
    throw new UnauthorizedError("EXPIRED_CREDENTIALS", "This agent API key has expired.");
  }

  const agent = store.state.agents.find((a) => a.id === credential.agent_id);
  if (!agent) {
    throw new UnauthorizedError("INVALID_CREDENTIALS", "Associated agent identity was not found.");
  }

  if (agent.status !== "active") {
    throw new UnauthorizedError("AGENT_DISABLED", `Agent ${agent.agent_code} is currently disabled.`);
  }

  checkRateLimit(`agent:${agent.id}`);

  const now = new Date().toISOString();
  credential.last_used_at = now;
  agent.last_seen_at = now;
  agent.last_activity_at = now;

  return {
    type: "agent",
    id: agent.id,
    agent_code: agent.agent_code,
    name: agent.name,
    workflow_id: agent.workflow_id,
    workflow_code: agent.workflow_code,
    credential_id: credential.id,
    permissions: [...agent.permissions]
  };
}

export async function authenticateAgentFromRequest(request: Request): Promise<Extract<AuthenticatedActor, { type: "agent" }>> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new UnauthorizedError("MISSING_CREDENTIALS", "Authorization: Bearer <agent_api_key> header is required.");
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new UnauthorizedError("MISSING_CREDENTIALS", "Agent API key is empty.");
  }

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const sb = getSupabaseAdmin();
    const tokenHash = hashAgentSecret(token);
    const { data: cred } = await sb
      .from("agent_credentials")
      .select("id, agent_id, expires_at, revoked_at")
      .eq("secret_hash", tokenHash)
      .maybeSingle();

    if (cred) {
      if (cred.revoked_at) {
        throw new UnauthorizedError("REVOKED_CREDENTIALS", "This agent API key has been revoked.");
      }
      if (cred.expires_at && new Date(cred.expires_at).getTime() <= Date.now()) {
        throw new UnauthorizedError("EXPIRED_CREDENTIALS", "This agent API key has expired.");
      }
      const { data: agent } = await sb
        .from("agents")
        .select("id, agent_code, name, workflow_id, status, workflows(code)")
        .eq("id", cred.agent_id)
        .maybeSingle();

      if (!agent) {
        throw new UnauthorizedError("INVALID_CREDENTIALS", "Associated agent identity was not found.");
      }
      if (agent.status !== "active") {
        throw new UnauthorizedError("AGENT_DISABLED", `Agent ${agent.agent_code} is currently disabled.`);
      }

      const { data: permRows } = await sb
        .from("agent_permissions")
        .select("permissions(name)")
        .eq("agent_id", agent.id);
      const permissions = (permRows ?? [])
        .map((r) => (r.permissions as unknown as { name?: PermissionKey } | null)?.name)
        .filter((p): p is PermissionKey => Boolean(p));

      checkRateLimit(`agent:${agent.id}`);
      const now = new Date().toISOString();
      await Promise.all([
        sb.from("agent_credentials").update({ last_used_at: now }).eq("id", cred.id),
        sb.from("agents").update({ last_seen_at: now, last_activity_at: now }).eq("id", agent.id)
      ]);

      const wf = agent.workflows as unknown as { code?: "W01" | "W04B" } | null;
      return {
        type: "agent",
        id: agent.id,
        agent_code: agent.agent_code,
        name: agent.name,
        workflow_id: agent.workflow_id,
        workflow_code: wf?.code ?? "W01",
        credential_id: cred.id,
        permissions
      };
    }
  }

  return authenticateAgentBearerHeader(authHeader);
}

/** Resolves a verified Supabase Auth user to a persistent operator profile. */
export async function getActiveHumanOperator(_request?: Request): Promise<Extract<AuthenticatedActor, { type: "human" }>> {
  const client = await getSupabaseUserClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) throw new UnauthorizedError("UNAUTHENTICATED", "Sign in to access operations.");

  const { data: profile, error: profileError } = await getSupabaseAdmin()
    .from("profiles")
    .select("id, full_name, email, status, roles(name)")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (profileError || !profile || profile.status !== "active") {
    throw new UnauthorizedError("OPERATOR_PROFILE_REQUIRED", "This account needs an active operator profile.");
  }
  const joinedRole = profile.roles as unknown as { name: RoleName } | null;
  const role = joinedRole?.name;
  if (!role || !ROLE_PERMISSION_MAP[role]) throw new UnauthorizedError("INVALID_OPERATOR_ROLE", "Operator role is unavailable.");
  return { type: "human", id: profile.id, email: profile.email, name: profile.full_name, role, permissions: ROLE_PERMISSION_MAP[role] };
}
