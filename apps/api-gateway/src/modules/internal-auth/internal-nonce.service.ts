
import { createHash } from "node:crypto";

import { redis } from "../../infra/redis/redis.client.js";

export class InternalNonceService {
  private readonly nonceTtlSeconds = 60;

  async claimNonce(
    keyId: string,
    nonce: string
  ): Promise<boolean> {
    const nonceHash = createHash("sha256")
      .update(nonce)
      .digest("hex");

    const key = `internal-auth:nonce:v1:${keyId}:${nonceHash}`;

    const result = await redis.set(
      key,
      "1",
      "EX",
      this.nonceTtlSeconds,
      "NX"
    );

    return result === "OK";
  }
}
