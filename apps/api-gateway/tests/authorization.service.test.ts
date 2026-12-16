
import { describe, it, expect } from "vitest";
import { AuthorizationService } from "../src/modules/auth/authorization.service.js";

describe("AuthorizationService", () => {
  const service = new AuthorizationService();

  it("should inherit default permissions from the merchant role", async () => {
    const permissions = await service.getEffectivePermissions(
      "tenant-123",
      "user-456",
      ["merchant"]
    );

    expect(permissions.has("products.read")).toBe(true);
    expect(permissions.has("products.create")).toBe(true);
    expect(permissions.has("orders.read")).toBe(true);
    expect(permissions.has("reports.export")).toBe(false);
  });

  it("should include additional permissions granted to an individual user", async () => {
    const permissions = await service.getEffectivePermissions(
      "tenant-123",
      "user-123",
      ["merchant"]
    );

    expect(permissions.has("reports.export")).toBe(true);
  });

  it("should not give another user the individual permission grant", async () => {
    const permissions = await service.getEffectivePermissions(
      "tenant-123",
      "user-456",
      ["merchant"]
    );

    expect(permissions.has("reports.export")).toBe(false);
  });

  it("should not leak individual grants across tenants", async () => {
    const permissions = await service.getEffectivePermissions(
      "tenant-456",
      "user-123",
      ["merchant"]
    );

    expect(permissions.has("reports.export")).toBe(false);
  });

  it("should combine permissions from multiple assigned roles", async () => {
    const permissions = await service.getEffectivePermissions(
      "tenant-123",
      "user-456",
      ["customer", "merchant"]
    );

    expect(permissions.has("products.create")).toBe(true);
    expect(permissions.has("orders.read")).toBe(true);
  });
});
