import { UnauthorizedError } from "@/lib/errors";
import { verifyAgentSecret } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { DIVB_JOB_CODES, type DivBJobCode } from "@/types/division-b";

export interface AuthenticatedDivBAgent {
  job_code: DivBJobCode;
  execution_identity: string;
}

const TOKEN_ENV_MAP: Record<DivBJobCode, string> = {
  B1: "DIVB_B1_TOKEN_HASH",
  B2: "DIVB_B2_TOKEN_HASH",
  B3: "DIVB_B3_TOKEN_HASH",
  B4: "DIVB_B4_TOKEN_HASH",
  B5: "DIVB_B5_TOKEN_HASH"
};

/**
 * Authenticates Division B Gemini jobs (B1–B5) via per-job SHA-256 hashed
 * Bearer tokens stored in server environment variables.
 * Never grants access to human-only approval RPCs or Division A endpoints.
 */
export function authenticateDivBAgent(
  request: Request,
  allowedJobs: readonly DivBJobCode[] = DIVB_JOB_CODES
): AuthenticatedDivBAgent {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new UnauthorizedError("MISSING_CREDENTIALS", "Authorization: Bearer <job_token> is required.");
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new UnauthorizedError("MISSING_CREDENTIALS", "Job Bearer token is empty.");
  }

  for (const jobCode of DIVB_JOB_CODES) {
    const expectedHash = process.env[TOKEN_ENV_MAP[jobCode]]?.trim();
    if (!expectedHash) continue;
    if (verifyAgentSecret(token, expectedHash)) {
      if (!allowedJobs.includes(jobCode)) {
        throw new UnauthorizedError(
          "JOB_SCOPE_DENIED",
          `Job ${jobCode} is not authorised for this endpoint.`
        );
      }
      checkRateLimit(`divb:${jobCode}`);
      const execId = request.headers.get("x-execution-id")?.trim();
      return {
        job_code: jobCode,
        execution_identity: execId ? `${jobCode}:${execId}` : jobCode
      };
    }
  }

  throw new UnauthorizedError("INVALID_CREDENTIALS", "Division B job token is invalid or not configured.");
}
