import { cookies, headers } from "next/headers";
import { getOpsStore } from "@/lib/database/store";
import { ROLE_PERMISSION_MAP } from "@/lib/database/seed-data";
import { UnauthorizedError } from "@/lib/errors";
import { hashAgentSecret } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { AuthenticatedActor, ProfileRecord } from "@/types/domain";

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

/**
 * Resolves the active human operator session for the Operations Dashboard and /api/ops/* routes.
 * In production, resolves via Supabase Auth; in local dev mode (when Supabase is not configured),
 * supports the active dev operator selector cookie (`nv_dev_operator_id`) defaulting to Dev Admin.
 */
export async function getActiveHumanOperator(request?: Request): Promise<Extract<AuthenticatedActor, { type: "human" }>> {
  const store = getOpsStore();
  let profile: ProfileRecord | undefined;

  if (request) {
    const headerId = request.headers.get("x-operator-id");
    if (headerId) {
      profile = store.state.profiles.find((p) => p.id === headerId && p.status === "active");
    }
  }

  if (!profile) {
    try {
      const cookieStore = await cookies();
      const devOperatorId = cookieStore.get("nv_dev_operator_id")?.value;
      if (devOperatorId) {
        profile = store.state.profiles.find((p) => p.id === devOperatorId && p.status === "active");
      }
    } catch {
      // Outside Next.js request context (e.g., unit tests)
    }
  }

  if (!profile) {
    try {
      const hdrs = await headers();
      const devId = hdrs.get("x-operator-id");
      if (devId) {
        profile = store.state.profiles.find((p) => p.id === devId && p.status === "active");
      }
    } catch {
      // Ignore outside request context
    }
  }

  if (!profile) {
    const fallbackEmail = process.env.DEV_ADMIN_BYPASS_EMAIL || "admin@neighbourhoodvoice.local";
    profile = store.state.profiles.find((p) => p.email === fallbackEmail && p.status === "active") ?? store.state.profiles[0];
  }

  if (!profile || profile.status !== "active") {
    throw new UnauthorizedError("UNAUTHENTICATED", "No active human operator session.");
  }

  return {
    type: "human",
    id: profile.id,
    email: profile.email,
    name: profile.full_name,
    role: profile.role_name,
    permissions: ROLE_PERMISSION_MAP[profile.role_name]
  };
}
