import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { turnstileService } from "../src/modules/security/turnstile.service.js";

describe("TurnstileService", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("should accept a valid token", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          action: "login",
        }),
        { status: 200 },
      ),
    );

    await expect(
      turnstileService.verify("valid-token", "login"),
    ).resolves.toBe(true);
  });

  it("should reject an invalid token", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          "error-codes": ["invalid-input-response"],
        }),
        { status: 200 },
      ),
    );

    await expect(
      turnstileService.verify("invalid-token", "login"),
    ).resolves.toBe(false);
  });

  it("should reject a token with the wrong action", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          action: "registration",
        }),
        { status: 200 },
      ),
    );

    await expect(
      turnstileService.verify("valid-token", "login"),
    ).resolves.toBe(false);
  });

  it("should reject an empty token without calling Cloudflare", async () => {
    await expect(
      turnstileService.verify("", "login"),
    ).resolves.toBe(false);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("should fail closed when Cloudflare is unavailable", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("Network failure"));

    await expect(
      turnstileService.verify("valid-token", "login"),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "BOT_PROTECTION_UNAVAILABLE",
    });
  });
});