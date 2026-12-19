
import express, {
  type Request,
  type Response,
  type NextFunction
} from "express";
import request from "supertest";
import { describe, it, expect } from "vitest";
import "../src/types/express.d.ts";

import { resolveTenant } from "../src/middleware/tenant-resolution.middleware.js";
import type { AuthenticatedUser } from "../src/types/auth.types.js";

function createTestApp(user?: AuthenticatedUser) {
  const app = express();

  app.get(
    "/tenant",
    (req, _res, next) => {
      if (user) {
        req.user = user;
      }

      next();
    },
    resolveTenant,
    (req, res) => {
      res.status(200).json({
        tenantId: req.tenant?.tenantId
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
      const appError = error as {
        statusCode?: number;
        code?: string;
      };

      res.status(appError.statusCode ?? 500).json({
        code: appError.code ?? "INTERNAL_ERROR"
      });
    }
  );

  return app;
}

describe("resolveTenant middleware", () => {
  it("should reject requests without authentication", async () => {
    const response = await request(createTestApp()).get("/tenant");

    expect(response.status).toBe(401);
  });

  it("should allow users with active tenant membership", async () => {
    const user: AuthenticatedUser = {
      userId: "user-123",
      tenantId: "tenant-123",
      roles: ["merchant"]
    };

    const response = await request(createTestApp(user)).get("/tenant");

    expect(response.status).toBe(200);
    expect(response.body.tenantId).toBe("tenant-123");
  });

  it("should reject users with revoked tenant membership", async () => {
    const user: AuthenticatedUser = {
      userId: "user-123",
      tenantId: "tenant-456",
      roles: ["merchant"]
    };

    const response = await request(createTestApp(user)).get("/tenant");

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("TENANT_MEMBERSHIP_INVALID");
  });

  it("should reject users without a tenant membership", async () => {
    const user: AuthenticatedUser = {
      userId: "user-999",
      tenantId: "tenant-123",
      roles: ["merchant"]
    };

    const response = await request(createTestApp(user)).get("/tenant");

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("TENANT_MEMBERSHIP_INVALID");
  });
});
