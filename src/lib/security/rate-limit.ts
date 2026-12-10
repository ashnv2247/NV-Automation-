import { RateLimitError } from "@/lib/errors";

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

export function checkRateLimit(key: string, limitPerMinute?: number): void {
  const limit = limitPerMinute ?? Number(process.env.AGENT_API_RATE_LIMIT_PER_MIN || 120);
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + 60_000 });
    return;
  }

  if (existing.count >= limit) {
    throw new RateLimitError(`Rate limit of ${limit} requests per minute exceeded.`);
  }

  existing.count += 1;
}

export function clearRateLimitBuckets(): void {
  buckets.clear();
}
