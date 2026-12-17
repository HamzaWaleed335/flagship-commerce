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
  })
  .superRefine((data, ctx) => {
    const jwtValues = [
      data.JWT_ISSUER,
      data.JWT_AUDIENCE,
      data.JWT_PUBLIC_KEY_BASE64
    ];

    const configuredCount = jwtValues.filter(Boolean).length;

    if (data.NODE_ENV === "production" && configuredCount !== 3) {
      ctx.addIssue({
        code: "custom",
        message: "All JWT environment variables are required in production"
      });
    }

    if (configuredCount > 0 && configuredCount !== 3) {
      ctx.addIssue({
        code: "custom",
        message: "JWT configuration must provide all three values together"
      });
    }
  });

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");
  console.error(parsedEnv.error.flatten());

  process.exit(1);
}

export const env = {
  ...parsedEnv.data,

  corsOrigins: parsedEnv.data.CORS_ORIGINS
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
};
