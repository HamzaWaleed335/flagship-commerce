
import { randomUUID } from "node:crypto";
import { redis } from "../../infra/redis/redis.client.js";

export interface SlidingWindowLogOptions {
  key: string;
  limit: number;
  windowMs: number;
}

export interface SlidingWindowLogResult {
  allowed: boolean;
  limit: number;
  currentCount: number;
  remaining: number;
  retryAfterMs: number;
}

const SLIDING_WINDOW_LOG_SCRIPT = `
local key = KEYS[1]

local nowMs = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]

local windowStart = nowMs - windowMs

-- Remove attempts outside the current window.
redis.call(
  "ZREMRANGEBYSCORE",
  key,
  "-inf",
  windowStart
)

-- Count attempts still inside the window.
local currentCount = redis.call("ZCARD", key)

-- Reject if the limit has already been reached.
if currentCount >= limit then
  local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")
  local retryAfterMs = windowMs

  if #oldest >= 2 then
    retryAfterMs = math.max(
      1,
      tonumber(oldest[2]) + windowMs - nowMs
    )
  end

  return {0, currentCount, retryAfterMs}
end

-- Record the new attempt.
redis.call("ZADD", key, nowMs, member)

-- Expire the key after the window.
redis.call("PEXPIRE", key, windowMs)

return {1, currentCount + 1, 0}
`;

export class SlidingWindowLogService {
  async consume(
    options: SlidingWindowLogOptions
  ): Promise<SlidingWindowLogResult> {
    const { key, limit, windowMs } = options;

    if (!key.trim()) {
      throw new Error("Rate-limit key is required");
    }

    if (!Number.isInteger(limit) || limit <= 0) {
      throw new Error("Rate limit must be a positive integer");
    }

    if (!Number.isInteger(windowMs) || windowMs <= 0) {
      throw new Error("Window duration must be a positive integer");
    }

    const nowMs = Date.now();
    const member = randomUUID();

    const result = (await redis.eval(
      SLIDING_WINDOW_LOG_SCRIPT,
      1,
      key,
      nowMs,
      windowMs,
      limit,
      member
    )) as [number, number, number];

    const [allowed, currentCount, retryAfterMs] = result;

    return {
      allowed: allowed === 1,
      limit,
      currentCount,
      remaining: Math.max(0, limit - currentCount),
      retryAfterMs
    };
  }
}
