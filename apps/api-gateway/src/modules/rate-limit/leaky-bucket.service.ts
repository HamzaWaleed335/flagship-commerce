
import { redis } from "../../infra/redis/redis.client.js";

export interface LeakyBucketOptions {
  key: string;
  capacity: number;
  leakIntervalMs: number;
}

export interface LeakyBucketResult {
  allowed: boolean;
  queueDepth: number;
  scheduledAt: number | null;
  retryAfterMs: number;
}

const LEAKY_BUCKET_SCRIPT = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local leakIntervalMs = tonumber(ARGV[2])

-- Use Redis server time so all application instances share one clock.
local time = redis.call("TIME")
local nowMs = (tonumber(time[1]) * 1000) + math.floor(tonumber(time[2]) / 1000)

local state = redis.call("HMGET", key, "level", "lastLeak")
local level = tonumber(state[1]) or 0
local lastLeak = tonumber(state[2]) or nowMs

-- Drain one queued request for each complete leak interval.
local elapsed = math.max(0, nowMs - lastLeak)
local leaked = math.floor(elapsed / leakIntervalMs)

level = math.max(0, level - leaked)

if level == 0 then
  lastLeak = nowMs
else
  lastLeak = lastLeak + (leaked * leakIntervalMs)
end

-- The bucket is full: do not reserve another slot.
if level >= capacity then
  local retryAfterMs = math.max(1, lastLeak + leakIntervalMs - nowMs)

  redis.call("HSET", key, "level", level, "lastLeak", lastLeak)
  redis.call("PEXPIRE", key, capacity * leakIntervalMs * 2)

  return {0, level, 0, retryAfterMs}
end

-- First request leaves immediately. Later requests are scheduled
-- one leak interval apart.
local scheduledAt = nowMs

if level > 0 then
  scheduledAt = lastLeak + (level * leakIntervalMs)
end

level = level + 1

redis.call("HSET", key, "level", level, "lastLeak", lastLeak)
redis.call("PEXPIRE", key, capacity * leakIntervalMs * 2)

return {1, level, scheduledAt, 0}
`;

export class LeakyBucketService {
  async reserve(options: LeakyBucketOptions): Promise<LeakyBucketResult> {
    const { key, capacity, leakIntervalMs } = options;

    if (!key.trim()) {
      throw new Error("Leaky bucket key is required");
    }

    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new Error("Bucket capacity must be a positive integer");
    }

    if (!Number.isInteger(leakIntervalMs) || leakIntervalMs <= 0) {
      throw new Error("Leak interval must be a positive integer");
    }

    const result = (await redis.eval(
      LEAKY_BUCKET_SCRIPT,
      1,
      key,
      capacity,
      leakIntervalMs,
    )) as [number, number, number, number];

    const [allowed, queueDepth, scheduledAt, retryAfterMs] = result;

    return {
      allowed: allowed === 1,
      queueDepth,
      scheduledAt: allowed === 1 ? scheduledAt : null,
      retryAfterMs,
    };
  }
}

export const leakyBucketService = new LeakyBucketService();
