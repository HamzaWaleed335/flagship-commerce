
import express from "express";
import request from "supertest";
import { describe, it, expect } from "vitest";

import { stripUntrustedHeaders } from "../src/middleware/strip-untrusted-headers.middleware.js";

describe("stripUntrustedHeaders middleware", () => {
  const app = express();

  app.use(stripUntrustedHeaders);

  app.get("/test", (req, res) => {
    res.status(200).json({
      headers: req.headers,
    });
  });

  it("should remove untrusted identity and internal-service headers", async () => {
    const response = await request(app)
      .get("/test")
      .set("X-User-Id", "attacker-user")
      .set("X-Tenant-Id", "attacker-tenant")
      .set("X-User-Roles", "admin")
      .set("X-User-Permissions", "orders.delete")
      .set("X-Authenticated-UserId", "fake-user")
      .set("X-Internal-User-Id", "fake-internal-user")
      .set("X-Internal-Tenant-Id", "fake-internal-tenant")
      .set("X-Internal-Roles", "admin")
      .set("X-Internal-Permissions", "all")
      .set("X-Internal-Service", "fake-service")
      .set("X-Service-Name", "fake-service")
      .set("X-Service-Token", "fake-secret");

    expect(response.status).toBe(200);

    const headers = response.body.headers;

    expect(headers["x-user-id"]).toBeUndefined();
    expect(headers["x-tenant-id"]).toBeUndefined();
    expect(headers["x-user-roles"]).toBeUndefined();
    expect(headers["x-user-permissions"]).toBeUndefined();
    expect(headers["x-authenticated-userid"]).toBeUndefined();
    expect(headers["x-internal-user-id"]).toBeUndefined();
    expect(headers["x-internal-tenant-id"]).toBeUndefined();
    expect(headers["x-internal-roles"]).toBeUndefined();
    expect(headers["x-internal-permissions"]).toBeUndefined();
    expect(headers["x-internal-service"]).toBeUndefined();
    expect(headers["x-service-name"]).toBeUndefined();
    expect(headers["x-service-token"]).toBeUndefined();
  });

  it("should preserve the Authorization header", async () => {
    const token = "Bearer test-jwt-token";

    const response = await request(app)
      .get("/test")
      .set("Authorization", token);

    expect(response.status).toBe(200);
    expect(response.body.headers.authorization).toBe(token);
  });

  it("should preserve unrelated request headers", async () => {
    const response = await request(app)
      .get("/test")
      .set("X-Request-Source", "web-client");

    expect(response.status).toBe(200);
    expect(response.body.headers["x-request-source"]).toBe("web-client");
  });
});
