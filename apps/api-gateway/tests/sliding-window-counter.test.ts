import { randomUUID } from "node:crypto";
import { beforeAll, describe, it, expect } from "vitest";

import { redis } from "../src/infra/redis/redis.client.js";
import { SlidingWindowCounterService } from "../src/modules/rate-limit/sliding-window-counter.service.js";

async function waitForRedisReady(): Promise<void> {
  if (redis.status === "ready") {
    return;
  }

  if (redis.status === "wait") {
    await redis.connect();
    return; // await redis.connect() resolves once Redis is ready
  }

  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Redis did not become ready within 5 seconds"));
    }, 5000);

    const onReady = () => {
      cleanup();
      resolve();
    };

    const onEnd = () => {
      cleanup();
      reject(new Error("Redis connection ended before becoming ready"));
    };

    const cleanup = () => {
      clearTimeout(timeout);
      redis.off("ready", onReady);
      redis.off("end", onEnd);
    };

    redis.once("ready", onReady);
    redis.once("end", onEnd);
  });
}

describe("SlidingWindowCounterService", () => {
  const service = new SlidingWindowCounterService();

  beforeAll(async () => {
    await waitForRedisReady();
  });

  // Removed redis.quit() here so parallel test files don't disconnect each other!

  it("should allow requests within the configured limit", async () => {
    const options = {
      tenantId: `test-within-limit-${randomUUID()}`,
      policy: "general-api-test",
      limit: 3,
      windowMs: 60_000,
    };

    const first = await service.consume(options);
    const second = await service.consume(options);
    const third = await service.consume(options);

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);
  });

  it("should reject requests exceeding the configured limit", async () => {
    const options = {
      tenantId: `test-over-limit-${randomUUID()}`,
      policy: "general-api-test",
      limit: 2,
      windowMs: 60_000,
    };

    await service.consume(options);
    await service.consume(options);

    const third = await service.consume(options);

    expect(third.allowed).toBe(false);
    expect(third.remaining).toBe(0);
    expect(third.retryAfterMs).toBeGreaterThan(0);
  });

  it("should enforce the limit under concurrent requests", async () => {
    const options = {
      tenantId: `test-concurrent-${randomUUID()}`,
      policy: "general-api-test",
      limit: 5,
      windowMs: 60_000,
    };

    const results = await Promise.all(
      Array.from({ length: 20 }, () => service.consume(options)),
    );

    const allowedCount = results.filter((result) => result.allowed).length;

    expect(allowedCount).toBe(5);
  });

  it("should keep different tenants' counters separate", async () => {
    const options = {
      policy: "general-api-test",
      limit: 1,
      windowMs: 60_000,
    };

    const tenantA = await service.consume({
      ...options,
      tenantId: `test-tenant-a-${randomUUID()}`,
    });

    const tenantB = await service.consume({
      ...options,
      tenantId: `test-tenant-b-${randomUUID()}`,
    });

    expect(tenantA.allowed).toBe(true);
    expect(tenantB.allowed).toBe(true);
  });
});
