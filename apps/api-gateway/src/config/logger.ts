import pino from "pino";
import { env } from "./env.js";

export const logger = pino({
  level: env.NODE_ENV === "production" ? "info" : "debug",

  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "password",
      "token",
      "accessToken",
      "refreshToken"
    ],
    censor: "[REDACTED]"
  },

  base: {
    service: "api-gateway",
    environment: env.NODE_ENV
  },

  timestamp: pino.stdTimeFunctions.isoTime
});