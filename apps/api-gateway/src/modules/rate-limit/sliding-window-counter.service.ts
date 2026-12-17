
import { redis } from "../../infra/redis/redis.client.js";

export interface SlidingWindowCounterOptions {
  tenantId: string;
  policy: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  estimatedCount: number;
  retryAfterMs: number;
}

const SLIDING_WINDOW_COUNTER_SCRIPT = `
local windowMs = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local nowMs = tonumber(ARGV[3])

-- Increment the current bucket atomically.
local currentCount = redis.call("INCR", KEYS[1])

-- Set expiration only when this counter is first created.
if currentCount == 1 then
  redis.call("PEXPIRE", KEYS[1], windowMs * 2)
end

-- Read the previous bucket.
local previousCount = tonumber(redis.call("GET", KEYS[2]) or "0")

-- Calculate the previous bucket's remaining weight.
local elapsedMs = nowMs % windowMs
local previousWeight = (windowMs - elapsedMs) / windowMs

-- Estimate requests within the sliding window.
local estimatedCount = currentCount + (previousCount * previousWeight)

local allowed = 0

if estimatedCount <= limit then
  allowed = 1
end

local remaining = math.max(0, math.floor(limit - estimatedCount))

-- Estimate when the client can retry if no more requests arrive.
local retryAfterMs = windowMs - elapsedMs

if currentCount > limit then
  retryAfterMs = retryAfterMs
    + math.ceil(windowMs * (1 - (limit / currentCount)))
end

return {
  allowed,
  currentCount,
  previousCount,
  tostring(estimatedCount),
  remaining,
  retryAfterMs
}
`;

export class SlidingWindowCounterService {
  async consume(
    options: SlidingWindowCounterOptions
  ): Promise<RateLimitResult> {
    const { tenantId, policy, limit, windowMs } = options;

    if (!tenantId.trim() || !policy.trim()) {
      throw new Error("Tenant ID and policy are required");
    }

    if (!Number.isInteger(limit) || limit <= 0) {
      throw new Error("Rate limit must be a positive integer");
    }

    if (!Number.isInteger(windowMs) || windowMs <= 0) {
      throw new Error("Window duration must be a positive integer");
    }

    const nowMs = Date.now();
    const bucket = Math.floor(nowMs / windowMs);

    const keyPrefix =
      `rate-limit:v1:${encodeURIComponent(policy)}:` +
      `${encodeURIComponent(tenantId)}`;

    const currentKey = `${keyPrefix}:${bucket}`;
    const previousKey = `${keyPrefix}:${bucket - 1}`;

    const result = (await redis.eval(
      SLIDING_WINDOW_COUNTER_SCRIPT,
      2,
      currentKey,
      previousKey,
      windowMs,
      limit,
      nowMs
    )) as [number, number, number, string, number, number];

    const [
      allowed,
      _currentCount,
      _previousCount,
      estimatedCount,
      remaining,
      retryAfterMs
    ] = result;

    return {
      allowed: allowed === 1,
      limit,
      remaining,
      estimatedCount: Number(estimatedCount),
      retryAfterMs: allowed === 1 ? 0 : retryAfterMs
    };
  }
}
