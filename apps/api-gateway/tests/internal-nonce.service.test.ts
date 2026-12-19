
import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { redis } from "../src/infra/redis/redis.client.js";
import { InternalNonceService } from "../src/modules/internal-auth/internal-nonce.service.js";

describe("InternalNonceService", () => {
  const service = new InternalNonceService();
  const testKeyId = `test-${randomUUID()}`;
  const testNonces = [randomUUID(), randomUUID()];

  beforeAll(async () => {
    if (redis.status === "wait") {
      await redis.connect();
    }

    if (redis.status !== "ready") {
      throw new Error("Redis must be ready for nonce tests");
    }
  });

  afterAll(async () => {
    const keys = testNonces.map((nonce) => {
      const nonceHash = createHash("sha256")
        .update(nonce)
        .digest("hex");

      return `internal-auth:nonce:v1:${testKeyId}:${nonceHash}`;
    });

    await redis.del(...keys);
  });

  it("should accept a nonce the first time", async () => {
    const nonce = testNonces[0]!;

    await expect(
      service.claimNonce(testKeyId, nonce),
    ).resolves.toBe(true);
  });

  it("should reject a nonce that has already been claimed", async () => {
    const nonce = testNonces[0]!;

    await expect(
      service.claimNonce(testKeyId, nonce),
    ).resolves.toBe(false);
  });

  it("should accept a different nonce", async () => {
    const nonce = testNonces[1]!;

    await expect(
      service.claimNonce(testKeyId, nonce),
    ).resolves.toBe(true);
  });

  it("should isolate nonce claims by key ID", async () => {
    const nonce = randomUUID();

    await expect(
      service.claimNonce("gateway-key-a", nonce),
    ).resolves.toBe(true);

    await expect(
      service.claimNonce("gateway-key-b", nonce),
    ).resolves.toBe(true);

    const hash = createHash("sha256").update(nonce).digest("hex");

    await redis.del(
      `internal-auth:nonce:v1:gateway-key-a:${hash}`,
      `internal-auth:nonce:v1:gateway-key-b:${hash}`,
    );
  });
});
