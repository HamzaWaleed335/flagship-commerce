
import type { Request, Response, NextFunction, RequestHandler } from "express";

import { AppError } from "../errors/app-error.js";
import { InternalNonceService } from "../modules/internal-auth/internal-nonce.service.js";
import { InternalSignatureVerificationService } from "../modules/internal-auth/internal-signature-verification.service.js";

const signatureVerifier = new InternalSignatureVerificationService();
const nonceService = new InternalNonceService();

function unauthorized(): AppError {
  return new AppError(
    401,
    "INVALID_INTERNAL_AUTH",
    "Internal request authentication failed"
  );
}

export function requireInternalAuth(
  expectedAudience: string
): RequestHandler {
  if (!expectedAudience.trim()) {
    throw new Error("Internal authentication audience is required");
  }

  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
    const headers = {
  keyId: req.get("x-internal-key-id"),
  timestamp: req.get("x-internal-timestamp"),
  nonce: req.get("x-internal-nonce"),
  signature: req.get("x-internal-signature"),
  audience: req.get("x-internal-audience"),
  tenantId: req.get("x-internal-tenant-id"),
  userId: req.get("x-internal-user-id")
};

const requiredValues = Object.values(headers);

if (
  requiredValues.some(
    (value) => typeof value !== "string" || value.length === 0
  )
) {
  throw unauthorized();
}

// TypeScript now receives an explicitly narrowed object.
const {
  keyId,
  timestamp,
  nonce,
  signature,
  audience,
  tenantId,
  userId
} = headers as {
  keyId: string;
  timestamp: string;
  nonce: string;
  signature: string;
  audience: string;
  tenantId: string;
  userId: string;
};

      // 3. Ensure this request is intended for this service.
      if (audience !== expectedAudience) {
        throw unauthorized();
      }

      // 4. Verify the HMAC using the original request body.
      const rawBody = req.rawBody?.toString("utf8") ?? "";

      const isValid = signatureVerifier.verify(
        {
          method: req.method,
          path: req.originalUrl,
          body: rawBody,
          audience,
          tenantId,
          userId
        },
        {
          keyId,
          timestamp,
          nonce,
          signature,
          audience,
          tenantId,
          userId
        }
      );

      if (!isValid) {
        throw unauthorized();
      }

      // 5. Atomically claim the nonce to prevent replay attacks.
      let nonceClaimed: boolean;

      try {
        nonceClaimed = await nonceService.claimNonce(keyId, nonce);
      } catch {
        throw new AppError(
          503,
          "INTERNAL_AUTH_UNAVAILABLE",
          "Internal request authentication is temporarily unavailable"
        );
      }

      if (!nonceClaimed) {
        throw unauthorized();
      }

      // 6. Establish trusted context only after all checks succeed.
      req.internalAuth = {
        keyId,
        audience,
        tenantId,
        userId
      };

      req.tenant = { tenantId };

      next();
    } catch (error) {
      next(error);
    }
  };
}
