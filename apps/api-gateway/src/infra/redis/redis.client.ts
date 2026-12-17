
import { Redis } from "ioredis";

import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";

export const redis = new Redis(env.REDIS_URL, {
  // Start connecting immediately instead of waiting for the first command.
  lazyConnect: false,

  enableReadyCheck: true,

  // Never queue commands while Redis is disconnected or reconnecting.
  enableOfflineQueue: false,

  // Maximum time allowed to establish a Redis connection.
  connectTimeout: 1000,

  // Maximum time allowed for an individual Redis command.
  commandTimeout: 500,

  // Limit retries for commands waiting on Redis.
  maxRetriesPerRequest: 1,

  // Keep reconnecting in the background.
  retryStrategy(attempt: number) {
    return Math.min(attempt * 200, 2000);
  },
});

redis.on("error", (error: Error) => {
  logger.error(
    { err: error, component: "redis" },
    "Redis connection error",
  );
});

redis.on("ready", () => {
  logger.info("Redis connection is ready");
});

redis.on("close", () => {
  logger.warn("Redis connection closed");
});
