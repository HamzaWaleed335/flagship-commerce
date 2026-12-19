
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { redis } from "../src/infra/redis/redis.client.js";
import { LeakyBucketService } from "../src/modules/rate-limit/leaky-bucket.service.js";

describe("LeakyBucketService", () => {
  const service = new LeakyBucketService();
  const testKey = `test:leaky-bucket:${randomUUID()}`;

  const testKeys = [
    `${testKey}:first`,
    `${testKey}:schedule`,
    `${testKey}:full`,
    `${testKey}:concurrency`,
    `${testKey}:provider-a`,
    `${testKey}:provider-b`,
  ];

  beforeAll(async () => {
    if (redis.status === "wait") {
      await redis.connect();
    }

    if (redis.status !== "ready") {
      await new Promise<void>((resolve, reject) => {
        const onReady = () => {
          cleanup();
          resolve();
        };

        const onError = (error: Error) => {
          cleanup();
          reject(error);
        };

        const cleanup = () => {
          redis.off("ready", onReady);
          redis.off("error", onError);
        };

        redis.once("ready", onReady);
        redis.once("error", onError);

        // Avoid missing the ready event between checking and subscribing.
        if (redis.status === "ready") {
          cleanup();
          resolve();
        }
      });
    }
  });

  afterAll(async () => {
    // Delete only this test suite's keys.
    // Do not quit the shared application Redis client.
    if (redis.status === "ready") {
      await redis.del(...testKeys);
    }
  });

  it("should schedule the first request immediately", async () => {
    const result = await service.reserve({
      key: testKeys[0]!,
      capacity: 3,
      leakIntervalMs: 1000,
    });

    expect(result.allowed).toBe(true);
    expect(result.queueDepth).toBe(1);
    expect(result.scheduledAt).not.toBeNull();
    expect(result.retryAfterMs).toBe(0);
  });

  it("should schedule subsequent requests one interval apart", async () => {
    const first = await service.reserve({
      key: testKeys[1]!,
      capacity: 3,
      leakIntervalMs: 1000,
    });

    const second = await service.reserve({
      key: testKeys[1]!,
      capacity: 3,
      leakIntervalMs: 1000,
    });

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(second.queueDepth).toBe(2);
    expect(second.scheduledAt! - first.scheduledAt!).toBe(1000);
  });

  it("should reject requests when the bucket is full", async () => {
    const options = {
      key: testKeys[2]!,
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
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        service.reserve({
          key: testKeys[3]!,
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
      key: testKeys[4]!,
      capacity: 1,
      leakIntervalMs: 60_000,
    });

    const second = await service.reserve({
      key: testKeys[5]!,
      capacity: 1,
      leakIntervalMs: 60_000,
    });

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
  });
});
