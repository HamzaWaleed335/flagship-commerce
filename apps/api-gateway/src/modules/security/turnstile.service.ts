import { z } from "zod";

import { env } from "../../config/env.js";
import { AppError } from "../../errors/app-error.js";

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const turnstileResponseSchema = z.object({
  success: z.boolean(),
  action: z.string().optional(),
  hostname: z.string().optional(),
});

export class TurnstileService {
  async verify(
    token: string,
    expectedAction: string,
  ): Promise<boolean> {
    if (!token || token.length > 2048) {
      return false;
    }

    if (!expectedAction.trim()) {
      throw new Error("Expected Turnstile action is required");
    }

    if (!env.TURNSTILE_SECRET_KEY) {
      throw new AppError(
        503,
        "BOT_PROTECTION_UNAVAILABLE",
        "Bot protection is temporarily unavailable",
      );
    }

    try {
      const response = await fetch(SITEVERIFY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          secret: env.TURNSTILE_SECRET_KEY,
          response: token,
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        throw new Error("Turnstile returned an unsuccessful HTTP response");
      }

      const body: unknown = await response.json();
      const parsed = turnstileResponseSchema.safeParse(body);

      if (!parsed.success) {
        throw new Error("Invalid response from Turnstile");
      }

      if (!parsed.data.success) {
        return false;
      }

      // If Cloudflare supplies an action, it must match.
      if (
        parsed.data.action !== undefined &&
        parsed.data.action !== expectedAction
      ) {
        return false;
      }

      // Production must receive and verify the expected action.
      if (
        env.NODE_ENV === "production" &&
        parsed.data.action !== expectedAction
      ) {
        return false;
      }

      return true;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      // Do not silently allow a request when Cloudflare cannot be reached.
      throw new AppError(
        503,
        "BOT_PROTECTION_UNAVAILABLE",
        "Bot protection is temporarily unavailable",
      );
    }
  }
}

export const turnstileService = new TurnstileService();