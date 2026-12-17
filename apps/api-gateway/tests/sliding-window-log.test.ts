
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, expect, it } from "vitest";

import { redis } from "../src/infra/redis/redis.client.js";
import { SlidingWindowLogService } from "../src/modules/rate-limit/sliding-window-log.service.js";

describe("SlidingWindowLogService", () => {
  const service = new SlidingWindowLogService();

  beforeAll(async () => {
    if (redis.status === "wait") {
      await redis.connect();
    }
  });

  afterAll(async () => {
    if (redis.status === "ready") {
      await redis.quit();
    }
  });

  it("should allow attempts within the configured limit", async () => {
    const key = `rate-limit:test:auth:${randomUUID()}`;

    const first = await service.consume({
      key,
      limit: 3,
      windowMs: 60_000
    });

    const second = await service.consume({
      key,
      limit: 3,
      windowMs: 60_000
    });

    const third = await service.consume({
      key,
      limit: 3,
      windowMs: 60_000
    });

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(true);
    expect(third.currentCount).toBe(3);
    expect(third.remaining).toBe(0);
  });

  it("should reject attempts exceeding the limit", async () => {
    const key = `rate-limit:test:auth:${randomUUID()}`;

    await service.consume({ key, limit: 2, windowMs: 60_000 });
    await service.consume({ key, limit: 2, windowMs: 60_000 });

    const third = await service.consume({
      key,
      limit: 2,
      windowMs: 60_000
    });

    expect(third.allowed).toBe(false);
    expect(third.currentCount).toBe(2);
    expect(third.remaining).toBe(0);
    expect(third.retryAfterMs).toBeGreaterThan(0);
  });

  it("should enforce the limit under concurrent requests", async () => {
    const key = `rate-limit:test:auth:${randomUUID()}`;

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        service.consume({
          key,
          limit: 5,
          windowMs: 60_000
        })
      )
    );

    const allowedCount = results.filter(
      (result) => result.allowed
    ).length;

    expect(allowedCount).toBe(5);
  });

  it("should keep separate keys isolated", async () => {
    const keyA = `rate-limit:test:auth:${randomUUID()}`;
    const keyB = `rate-limit:test:auth:${randomUUID()}`;

    const resultA = await service.consume({
      key: keyA,
      limit: 1,
      windowMs: 60_000
    });

    const resultB = await service.consume({
      key: keyB,
      limit: 1,
      windowMs: 60_000
    });

    expect(resultA.allowed).toBe(true);
    expect(resultB.allowed).toBe(true);
  });

  it("should allow a new attempt after the old window expires", async () => {
    const key = `rate-limit:test:auth:${randomUUID()}`;

    const first = await service.consume({
      key,
      limit: 1,
      windowMs: 100
    });

    expect(first.allowed).toBe(true);

    const blocked = await service.consume({
      key,
      limit: 1,
      windowMs: 100
    });

    expect(blocked.allowed).toBe(false);

    await new Promise((resolve) => setTimeout(resolve, 150));

    const afterWindow = await service.consume({
      key,
      limit: 1,
      windowMs: 100
    });

    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.currentCount).toBe(1);
  });
});
