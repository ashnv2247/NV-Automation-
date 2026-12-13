import { getSupabaseUserClient } from "@/lib/database/supabase-user";
import { getSupabaseAdmin } from "@/lib/database/supabase-server";
import { getOpsStore } from "@/lib/database/store";
import { ROLE_PERMISSION_MAP } from "@/lib/database/seed-data";
import { UnauthorizedError } from "@/lib/errors";
import { hashAgentSecret } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { AuthenticatedActor, RoleName } from "@/types/domain";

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
  return authenticateAgentBearerHeader(request.headers.get("authorization"));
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
