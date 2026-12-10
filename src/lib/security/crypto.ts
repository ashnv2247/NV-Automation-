import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Generates a cryptographically secure machine API key.
 * Format: nvops_<prefix>_<randomSecret>
 * Only the full key is returned once at creation time; only the prefix and SHA-256 hash are stored.
 */
export function generateAgentSecret(): {
  plainSecret: string;
  prefix: string;
  secretHash: string;
} {
  const prefix = randomBytes(4).toString("hex");
  const token = randomBytes(24).toString("base64url");
  const plainSecret = `nvops_${prefix}_${token}`;
  const secretHash = hashAgentSecret(plainSecret);
  return { plainSecret, prefix: `nvops_${prefix}`, secretHash };
}

export function hashAgentSecret(plainSecret: string): string {
  return createHash("sha256").update(plainSecret, "utf8").digest("hex");
}

export function verifyAgentSecret(plainSecret: string, expectedHash: string): boolean {
  const actualHash = hashAgentSecret(plainSecret);
  const a = Buffer.from(actualHash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function hashRequestPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload ?? null)).digest("hex");
}
