
import express from "express";
import type { ErrorRequestHandler } from "express";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { AppError } from "../src/errors/app-error.js";
import { redis } from "../src/infra/redis/redis.client.js";
import { InternalSignatureService } from "../src/modules/internal-auth/internal-signature.service.js";
import { requireInternalAuth } from "../src/middleware/require-internal-auth.middleware.js";

const signer = new InternalSignatureService();
function isRedisReady(): boolean {
  return redis.status === "ready";
}
const audience = "order-service";
const tenantId = "tenant-integration-test";
const userId = "user-integration-test";
const path = "/internal/orders";
const body = JSON.stringify({ productId: "product-1", quantity: 2 });

function createApp() {
  const app = express();

  app.use(
    express.json({
      verify: (req, _res, buffer) => {
        req.rawBody = Buffer.from(buffer);
      },
    })
  );

  app.all(path, requireInternalAuth(audience), (req, res) => {
    res.status(200).json({
      authenticated: true,
      internalAuth: req.internalAuth,
      tenant: req.tenant,
    });
  });

  const errorHandler: ErrorRequestHandler = (
    error: unknown,
    _req,
    res,
    _next
  ) => {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        code: error.code,
        message: error.message,
      });
      return;
    }

    res.status(500).json({ message: "Internal server error" });
  };

  app.use(errorHandler);

  return app;
}

const app = createApp();



function createSignedHeaders(
  requestBody: string,
  requestPath = path
): Record<string, string> {
  const signed = signer.createSignature({
    method: "POST",
    path: requestPath,
    audience,
    tenantId,
    userId,
    body: requestBody,
  });

  return {
    "x-internal-key-id": signed.keyId,
    "x-internal-timestamp": signed.timestamp,
    "x-internal-nonce": signed.nonce,
    "x-internal-signature": signed.signature,
    "x-internal-audience": signed.audience,
    "x-internal-tenant-id": signed.tenantId,
    "x-internal-user-id": signed.userId,
  };
}

function sendSignedRequest(
  headers: Record<string, string>,
  requestBody = body,
  method: "post" | "put" = "post",
  requestPath = path
) {
  return request(app)[method](requestPath)
    .set(headers)
    .set("Content-Type", "application/json")
    .send(requestBody);
}

describe("Internal authentication integration", () => {
  beforeAll(async () => {
    await redis.ping();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    // Keep the shared Redis client available for other test files.
    if (redis.status === "end") {
      await redis.connect();
    }
  });

  it("accepts a genuinely signed request and establishes trusted context", async () => {
    const headers = createSignedHeaders(body);

    const response = await sendSignedRequest(headers);

    expect(response.status).toBe(200);
    expect(response.body.authenticated).toBe(true);
    expect(response.body.internalAuth).toEqual({
      keyId: headers["x-internal-key-id"],
      audience,
      tenantId,
      userId,
    });
    expect(response.body.tenant).toEqual({ tenantId });
  });

  it("rejects a request when its body is modified", async () => {
    const headers = createSignedHeaders(body);
    const modifiedBody = JSON.stringify({
      productId: "product-1",
      quantity: 999,
    });

    const response = await sendSignedRequest(headers, modifiedBody);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("INVALID_INTERNAL_AUTH");
  });

  it("rejects a request when its tenant header is modified", async () => {
    const headers = createSignedHeaders(body);
    headers["x-internal-tenant-id"] = "another-tenant";

    const response = await sendSignedRequest(headers);

    expect(response.status).toBe(401);
  });

  it("rejects a request when its user header is modified", async () => {
    const headers = createSignedHeaders(body);
    headers["x-internal-user-id"] = "another-user";

    const response = await sendSignedRequest(headers);

    expect(response.status).toBe(401);
  });

  it("rejects a request sent with a different HTTP method", async () => {
    const headers = createSignedHeaders(body);

    const response = await sendSignedRequest(
      headers,
      body,
      "put"
    );

    expect(response.status).toBe(401);
  });

  it("rejects a request sent to a different path", async () => {
    const headers = createSignedHeaders(body);

    const response = await sendSignedRequest(
      headers,
      body,
      "post",
      `${path}?unexpected=true`
    );

    expect(response.status).toBe(401);
  });

  it("rejects a replayed request using the same nonce", async () => {
    const headers = createSignedHeaders(body);

    const firstResponse = await sendSignedRequest(headers);
    const secondResponse = await sendSignedRequest(headers);

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(401);
  });

  it("rejects an expired signature", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    const headers = createSignedHeaders(body);

    // Move beyond the verifier's 30-second clock-skew allowance.
    vi.setSystemTime(Date.now() + 31_000);

    const response = await sendSignedRequest(headers);

    expect(response.status).toBe(401);
  });

  it("returns 503 when Redis is unavailable for nonce verification", async () => {
    const headers = createSignedHeaders(body);

    redis.disconnect();

    try {
      const response = await sendSignedRequest(headers);

      expect(response.status).toBe(503);
      expect(response.body.code).toBe("INTERNAL_AUTH_UNAVAILABLE");
    } 
   finally {
      console.log("[Redis cleanup] Before reconnect:", redis.status);

      if (!isRedisReady()) {
        try {
          if (redis.status === "end" || redis.status === "close") {
            await redis.connect();
          }

          if (!isRedisReady()) {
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
            });
          }
        } catch (error) {
          console.error("[Redis cleanup] Reconnect failed:", error);
          throw error;
        }
      }

      console.log("[Redis cleanup] After reconnect:", redis.status);
    }
   
  });
});
