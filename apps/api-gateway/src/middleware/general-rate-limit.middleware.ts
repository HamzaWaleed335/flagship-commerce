
import type { Request, Response, NextFunction } from "express";

import { AppError } from "../errors/app-error.js";
import { GENERAL_API_RATE_LIMIT } from "../config/rate-limit.js";
import { SlidingWindowCounterService } from "../modules/rate-limit/sliding-window-counter.service.js";
import { inMemoryRateLimitService } from "../modules/rate-limit/in-memory-rate-limit.service.js";
import {
  redisCircuitBreaker,
  RedisCircuitOpenError,
} from "../infra/redis/redis-circuit-breaker.js";
import { isRedisUnavailableError } from "../infra/redis/redis-errors.js";
import { logger } from "../config/logger.js";

const rateLimitService = new SlidingWindowCounterService();

export async function generalRateLimit(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const tenantId = req.tenant?.tenantId;

    if (!tenantId) {
      throw new AppError(
        500,
        "TENANT_CONTEXT_MISSING",
        "Tenant context is unavailable",
      );
    }

    let result;

    try {
      result = await redisCircuitBreaker.execute(
        () =>
          rateLimitService.consume({
            tenantId,
            ...GENERAL_API_RATE_LIMIT,
          }),
        isRedisUnavailableError,
      );
    } catch (error) {
      if (error instanceof RedisCircuitOpenError) {
        logger.warn(
          {
            component: "rate-limit",
            circuitState: "open",
            tenantId,
          },
          "Redis circuit breaker is open",
        );

        logger.warn(
          {
            component: "rate-limit",
            fallback: "in-memory",
            tenantId,
          },
          "Using in-memory rate limit fallback",
        );

        result = inMemoryRateLimitService.consume({
          tenantId,
          ...GENERAL_API_RATE_LIMIT,
        });
      } else if (isRedisUnavailableError(error)) {
        logger.warn(
          {
            component: "rate-limit",
            fallback: "in-memory",
            tenantId,
          },
          "Using in-memory rate limit fallback",
        );

        result = inMemoryRateLimitService.consume({
          tenantId,
          ...GENERAL_API_RATE_LIMIT,
        });
      } else {
        throw error;
      }
    }

    const resetSeconds = Math.ceil(
      (GENERAL_API_RATE_LIMIT.windowMs -
        (Date.now() % GENERAL_API_RATE_LIMIT.windowMs)) /
        1000,
    );

    res.setHeader("RateLimit-Limit", result.limit);
    res.setHeader("RateLimit-Remaining", result.remaining);
    res.setHeader("RateLimit-Reset", resetSeconds);
    res.setHeader(
      "RateLimit-Policy",
      `${result.limit};w=${GENERAL_API_RATE_LIMIT.windowMs / 1000}`,
    );

    if (!result.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(result.retryAfterMs / 1000),
      );

      res.setHeader("Retry-After", retryAfterSeconds);

      res.status(429).json({
        success: false,
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many requests. Please try again later.",
        },
      });

      return;
    }

    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }

    next(
      new AppError(
        503,
        "RATE_LIMIT_SERVICE_UNAVAILABLE",
        "Request protection is temporarily unavailable",
      ),
    );
  }
}
