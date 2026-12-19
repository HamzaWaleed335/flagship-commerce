
import "dotenv/config";
import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    PORT: z.coerce.number().int().min(1).max(65535).default(3000),

    CORS_ORIGINS: z.string().default("http://localhost:3001"),

    JWT_ISSUER: z.string().min(1).optional(),
    JWT_AUDIENCE: z.string().min(1).optional(),
    JWT_PUBLIC_KEY_BASE64: z.string().min(1).optional(),

    REDIS_URL: z.string().url().default("redis://127.0.0.1:6379"),

    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),

    INTERNAL_SERVICE_ACTIVE_KEY_ID: z.string().min(1).optional(),
    INTERNAL_SERVICE_KEYS_JSON: z.string().min(1).optional(),
    CATALOG_SERVICE_URL: z.string().url().default("http://localhost:3001"),

    ORDER_SERVICE_URL: z.string().url().default("http://localhost:3002"),

    INTERNAL_SERVICE_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(100)
      .max(30_000)
      .default(5_000),
  })
  .superRefine((data, ctx) => {
    // JWT configuration
    const jwtValues = [
      data.JWT_ISSUER,
      data.JWT_AUDIENCE,
      data.JWT_PUBLIC_KEY_BASE64
    ];

    const jwtConfiguredCount = jwtValues.filter(Boolean).length;

    if (data.NODE_ENV === "production" && jwtConfiguredCount !== 3) {
      ctx.addIssue({
        code: "custom",
        message: "All JWT environment variables are required in production"
      });
    }

    if (jwtConfiguredCount > 0 && jwtConfiguredCount !== 3) {
      ctx.addIssue({
        code: "custom",
        message: "JWT configuration must provide all three values together"
      });
    }

    // Internal service signing configuration
    const internalKeyValues = [
      data.INTERNAL_SERVICE_ACTIVE_KEY_ID,
      data.INTERNAL_SERVICE_KEYS_JSON
    ];

    const internalConfiguredCount = internalKeyValues.filter(Boolean).length;

    if (
      data.NODE_ENV === "production" &&
      internalConfiguredCount !== 2
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Internal service signing configuration is required in production"
      });
    }

    if (internalConfiguredCount > 0 && internalConfiguredCount !== 2) {
      ctx.addIssue({
        code: "custom",
        message: "Both internal service signing variables must be configured together"
      });
    }

    if (data.INTERNAL_SERVICE_KEYS_JSON) {
      try {
        const keys: unknown = JSON.parse(data.INTERNAL_SERVICE_KEYS_JSON);

        if (
          typeof keys !== "object" ||
          keys === null ||
          Array.isArray(keys)
        ) {
          throw new Error("Keys must be a JSON object");
        }

        const keyEntries = Object.entries(keys);

        if (keyEntries.length === 0) {
          throw new Error("At least one signing key is required");
        }

        for (const [keyId, secret] of keyEntries) {
          if (
            !keyId.trim() ||
            typeof secret !== "string" ||
            !/^[A-Za-z0-9+/]+={0,2}$/.test(secret) ||
            Buffer.from(secret, "base64").length < 32
          ) {
            throw new Error("Invalid signing key");
          }
        }

        if (
          data.INTERNAL_SERVICE_ACTIVE_KEY_ID &&
          !Object.hasOwn(keys, data.INTERNAL_SERVICE_ACTIVE_KEY_ID)
        ) {
          throw new Error("Active signing key ID does not exist");
        }
      } catch {
        ctx.addIssue({
          code: "custom",
          message: "Invalid internal service signing key configuration"
        });
      }
    }
  });

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");
  console.error(parsedEnv.error.flatten());

  process.exit(1);
}

const internalServiceKeys = parsedEnv.data.INTERNAL_SERVICE_KEYS_JSON
  ? Object.fromEntries(
      Object.entries(
        JSON.parse(parsedEnv.data.INTERNAL_SERVICE_KEYS_JSON) as Record<
          string,
          string
        >
      ).map(([keyId, secret]) => [
        keyId,
        Buffer.from(secret, "base64")
      ])
    )
  : {};

export const env = {
  ...parsedEnv.data,

  internalServiceActiveKeyId:
    parsedEnv.data.INTERNAL_SERVICE_ACTIVE_KEY_ID,

  internalServiceKeys,

  corsOrigins: parsedEnv.data.CORS_ORIGINS
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
};
