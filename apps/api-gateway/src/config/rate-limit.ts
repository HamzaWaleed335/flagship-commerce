//policy for rate limiting
export const GENERAL_API_RATE_LIMIT = {
  policy: "general-api",
  limit: 100,
  windowMs: 60_000
} as const;
