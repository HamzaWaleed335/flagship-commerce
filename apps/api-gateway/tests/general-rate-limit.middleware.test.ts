
import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthenticatedUser } from "../src/types/auth.types.js";
import { redis } from "../src/infra/redis/redis.client.js";
import { generalRateLimit } from "../src/middleware/general-rate-limit.middleware.js";



declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      tenant?: {
        tenantId: string;
      };
    }
  }
}
function createTestApp(tenantId: string) {
  const app = express();

  app.use((req, _res, next) => {
    req.tenant = { tenantId };
    next();
  });
  

  app.get("/test", generalRateLimit, (_req, res) => {
    res.status(200).json({ success: true });
  });

  return app;
}

describe("General rate-limit middleware", () => {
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

  it("should allow requests and return rate-limit headers", async () => {
    const app = createTestApp(`http-test-${randomUUID()}`);

    const response = await request(app).get("/test");

    expect(response.status).toBe(200);
    expect(response.headers["ratelimit-limit"]).toBe("100");
    expect(response.headers["ratelimit-remaining"]).toBeDefined();
    expect(response.headers["ratelimit-reset"]).toBeDefined();
    expect(response.headers["ratelimit-policy"]).toBe("100;w=60");
  });

  it("should return 429 after the tenant exceeds its limit", async () => {
    const app = createTestApp(`http-test-${randomUUID()}`);

    for (let i = 0; i < 100; i++) {
      const response = await request(app).get("/test");
      expect(response.status).toBe(200);
    }

    const response = await request(app).get("/test");

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(response.headers["retry-after"]).toBeDefined();
  });

  it("should reject requests without tenant context", async () => {
    const app = express();

    app.get("/test", generalRateLimit, (_req, res) => {
      res.status(200).json({ success: true });
    });
    app.use((error: { statusCode?: number; code?: string },
  _req: express.Request,
  res: express.Response,
  _next: express.NextFunction
) => {
  res.status(error.statusCode ?? 500).json({
    error: {
      code: error.code ?? "INTERNAL_ERROR"
    }
  });
});

    const response = await request(app).get("/test");

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("TENANT_CONTEXT_MISSING");
  });
  
});
