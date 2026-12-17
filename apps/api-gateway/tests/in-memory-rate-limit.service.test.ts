
import { describe, expect, it } from "vitest";

import { InMemoryRateLimitService } from "../src/modules/rate-limit/in-memory-rate-limit.service.js";

describe("InMemoryRateLimitService", () => {
  it("should enforce the configured limit", () => {
    const service = new InMemoryRateLimitService();

    const options = {
      tenantId: "tenant-a",
      policy: "general-api",
      limit: 2,
      windowMs: 60_000,
    };

    expect(service.consume(options).allowed).toBe(true);
    expect(service.consume(options).allowed).toBe(true);
    expect(service.consume(options).allowed).toBe(false);
  });

  it("should isolate different tenants", () => {
    const service = new InMemoryRateLimitService();

    const common = {
      policy: "general-api",
      limit: 1,
      windowMs: 60_000,
    };

    expect(
      service.consume({ ...common, tenantId: "tenant-a" }).allowed,
    ).toBe(true);

    expect(
      service.consume({ ...common, tenantId: "tenant-b" }).allowed,
    ).toBe(true);

    expect(
      service.consume({ ...common, tenantId: "tenant-a" }).allowed,
    ).toBe(false);
  });
});
