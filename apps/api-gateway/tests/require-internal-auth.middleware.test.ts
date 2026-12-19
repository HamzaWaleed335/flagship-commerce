
import express, { type Request, type Response, type NextFunction } from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../src/types/express.d.ts";

import { AppError } from "../src/errors/app-error.js";

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  claimNonce: vi.fn()
}));

vi.mock("../src/modules/internal-auth/internal-signature-verification.service.js", () => ({
  InternalSignatureVerificationService: class {
    verify = mocks.verify;
  }
}));

vi.mock("../src/modules/internal-auth/internal-nonce.service.js", () => ({
  InternalNonceService: class {
    claimNonce = mocks.claimNonce;
  }
}));

import { requireInternalAuth } from "../src/middleware/require-internal-auth.middleware.js";

const validHeaders = {
  "x-internal-key-id": "gateway-2026-01",
  "x-internal-timestamp": "1797680000000",
  "x-internal-nonce": "12345678-1234-4234-8234-123456789012",
  "x-internal-signature": "a".repeat(64),
  "x-internal-audience": "order-service",
  "x-internal-tenant-id": "tenant-123",
  "x-internal-user-id": "user-123"
};

function createApp() {
  const app = express();

  app.use(
    express.json({
      verify: (req, _res, buffer) => {
        req.rawBody = Buffer.from(buffer);
      }
    })
  );

  app.post(
    "/internal/orders",
    requireInternalAuth("order-service"),
    (req, res) => {
      res.status(200).json({
        internalAuth: req.internalAuth,
        tenant: req.tenant
      });
    }
  );

  app.use(
    (
      error: unknown,
      _req: Request,
      res: Response,
      _next: NextFunction
    ) => {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          code: error.code
        });
        return;
      }

      res.status(500).json({
        code: "INTERNAL_ERROR"
      });
    }
  );

  return app;
}

describe("requireInternalAuth middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.verify.mockReturnValue(true);
    mocks.claimNonce.mockResolvedValue(true);
  });

  it("should accept a valid internal request", async () => {
    const response = await request(createApp())
      .post("/internal/orders")
      .set(validHeaders)
      .send({ orderId: "order-123" });

    expect(response.status).toBe(200);

    expect(response.body.internalAuth).toEqual({
      keyId: "gateway-2026-01",
      audience: "order-service",
      tenantId: "tenant-123",
      userId: "user-123"
    });

    expect(response.body.tenant).toEqual({
      tenantId: "tenant-123"
    });

    expect(mocks.verify).toHaveBeenCalledOnce();
    expect(mocks.claimNonce).toHaveBeenCalledOnce();
  });

  it("should reject a request with a missing internal header", async () => {
    const headers = { ...validHeaders };
    delete (headers as Partial<typeof validHeaders>)["x-internal-user-id"];

    const response = await request(createApp())
      .post("/internal/orders")
      .set(headers)
      .send({ orderId: "order-123" });

    expect(response.status).toBe(401);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.claimNonce).not.toHaveBeenCalled();
  });

  it("should reject an incorrect audience", async () => {
    const response = await request(createApp())
      .post("/internal/orders")
      .set({
        ...validHeaders,
        "x-internal-audience": "catalog-service"
      })
      .send({ orderId: "order-123" });

    expect(response.status).toBe(401);
    expect(mocks.verify).not.toHaveBeenCalled();
    expect(mocks.claimNonce).not.toHaveBeenCalled();
  });

  it("should reject an invalid signature", async () => {
    mocks.verify.mockReturnValue(false);

    const response = await request(createApp())
      .post("/internal/orders")
      .set(validHeaders)
      .send({ orderId: "order-123" });

    expect(response.status).toBe(401);
    expect(mocks.claimNonce).not.toHaveBeenCalled();
  });

  it("should reject a replayed nonce", async () => {
    mocks.claimNonce.mockResolvedValue(false);

    const response = await request(createApp())
      .post("/internal/orders")
      .set(validHeaders)
      .send({ orderId: "order-123" });

    expect(response.status).toBe(401);
    expect(mocks.verify).toHaveBeenCalledOnce();
    expect(mocks.claimNonce).toHaveBeenCalledOnce();
  });

  it("should fail closed when Redis is unavailable", async () => {
    mocks.claimNonce.mockRejectedValue(
      new Error("Redis connection refused")
    );

    const response = await request(createApp())
      .post("/internal/orders")
      .set(validHeaders)
      .send({ orderId: "order-123" });

    expect(response.status).toBe(503);
    expect(response.body.code).toBe("INTERNAL_AUTH_UNAVAILABLE");
  });

  it("should verify the original raw request body", async () => {
    const body = { orderId: "order-123", amount: 500 };

    await request(createApp())
      .post("/internal/orders")
      .set(validHeaders)
      .send(body);

    const verificationRequest = mocks.verify.mock.calls[0]?.[0];

    expect(verificationRequest.body).toBe(JSON.stringify(body));
  });
});
