
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { redis } from "../src/infra/redis/redis.client.js";
import { LeakyBucketService } from "../src/modules/rate-limit/leaky-bucket.service.js";

describe("LeakyBucketService", () => {
  const service = new LeakyBucketService();
  const testKey = `test:leaky-bucket:${randomUUID()}`;

  beforeAll(async () => {
    if (redis.status === "wait") {
      await redis.connect();
    }
  });

  afterAll(async () => {
  if (redis.status !== "ready") {
    return;
  }

  await redis.del(
    ...[
      "first",
      "schedule",
      "full",
      "concurrency",
      "provider-a",
      "provider-b",
    ].map((suffix) => `${testKey}:${suffix}`),
  );
});

  it("should schedule the first request immediately", async () => {
    const result = await service.reserve({
      key: `${testKey}:first`,
      capacity: 3,
      leakIntervalMs: 1000,
    });

    expect(result.allowed).toBe(true);
    expect(result.queueDepth).toBe(1);
    expect(result.scheduledAt).not.toBeNull();
    expect(result.retryAfterMs).toBe(0);
  });

  it("should schedule subsequent requests one interval apart", async () => {
    const key = `${testKey}:schedule`;

    const first = await service.reserve({
      key,
      capacity: 3,
      leakIntervalMs: 1000,
    });

    const second = await service.reserve({
      key,
      capacity: 3,
      leakIntervalMs: 1000,
    });

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(second.queueDepth).toBe(2);
    expect(second.scheduledAt! - first.scheduledAt!).toBe(1000);
  });

  it("should reject requests when the bucket is full", async () => {
    const key = `${testKey}:full`;
    const options = {
      key,
      capacity: 2,
      leakIntervalMs: 60_000,
    };

    await service.reserve(options);
    await service.reserve(options);

    const rejected = await service.reserve(options);

    expect(rejected.allowed).toBe(false);
    expect(rejected.queueDepth).toBe(2);
    expect(rejected.scheduledAt).toBeNull();
    expect(rejected.retryAfterMs).toBeGreaterThan(0);
  });

  it("should allow exactly the bucket capacity under concurrency", async () => {
    const key = `${testKey}:concurrency`;

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        service.reserve({
          key,
          capacity: 5,
          leakIntervalMs: 60_000,
        }),
      ),
    );

    expect(results.filter((result) => result.allowed)).toHaveLength(5);
    expect(results.filter((result) => !result.allowed)).toHaveLength(15);
  });

  it("should isolate different provider keys", async () => {
    const first = await service.reserve({
      key: `${testKey}:provider-a`,
      capacity: 1,
      leakIntervalMs: 60_000,
    });

    const second = await service.reserve({
      key: `${testKey}:provider-b`,
      capacity: 1,
      leakIntervalMs: 60_000,
    });

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
  });
});
