
import express, { type Request, type Response, type NextFunction } from "express";
import request from "supertest";
import { describe, it, expect } from "vitest";

import "../src/middleware/jwt.middleware.js";

import { authorizePermissions } from "../src/middleware/authorize-permissions.middleware.js";
import type { AuthenticatedUser } from "../src/types/auth.types.js";

function createTestApp(user?: AuthenticatedUser) {
  const app = express();

  app.get(
    "/reports",
    (req, _res, next) => {
      if (user) {
        req.user = user;
      }

      next();
    },
    authorizePermissions("reports.export"),
    (_req, res) => {
      res.status(200).json({ message: "Access granted" });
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

describe("authorizePermissions middleware", () => {
  it("should reject requests without an authenticated user", async () => {
    const response = await request(createTestApp()).get("/reports");

    expect(response.status).toBe(401);
  });

  it("should reject users without the required permission", async () => {
    const app = createTestApp({
      userId: "user-456",
      tenantId: "tenant-123",
      roles: ["merchant"]
    });

    const response = await request(app).get("/reports");

    expect(response.status).toBe(403);
  });

  it("should allow users with an individually granted permission", async () => {
    const app = createTestApp({
      userId: "user-123",
      tenantId: "tenant-123",
      roles: ["merchant"]
    });

    const response = await request(app).get("/reports");

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Access granted");
  });

  it("should reject the same user ID when the tenant is different", async () => {
    const app = createTestApp({
      userId: "user-123",
      tenantId: "tenant-456",
      roles: ["merchant"]
    });

    const response = await request(app).get("/reports");

    expect(response.status).toBe(403);
  });
});
