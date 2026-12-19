
import { createHash, createHmac, randomUUID } from "node:crypto";

import { env } from "../../config/env.js";
import { AppError } from "../../errors/app-error.js";

export interface InternalSignatureHeaders {
  keyId: string;
  timestamp: string;
  nonce: string;
  signature: string;
  audience: string;
  tenantId: string;
  userId: string;
}

export interface InternalRequestData {
  method: string;
  path: string;
  audience: string;
  tenantId: string;
  userId: string;
  body?: string;
}

function isSafeCanonicalField(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= 512 &&
    !/[\r\n]/.test(value)
  );
}

export class InternalSignatureService {
  createSignature(
    request: InternalRequestData
  ): InternalSignatureHeaders {
    const keyId = env.internalServiceActiveKeyId;

    if (!keyId) {
      throw new AppError(
        503,
        "INTERNAL_SIGNING_UNAVAILABLE",
        "Internal request signing is not configured"
      );
    }

    const secret = env.internalServiceKeys[keyId];

    if (!secret) {
      throw new AppError(
        503,
        "INTERNAL_SIGNING_KEY_UNAVAILABLE",
        "Internal signing key is unavailable"
      );
    }

    const fields = [
      request.method,
      request.path,
      request.audience,
      request.tenantId,
      request.userId,
    ];

    if (!fields.every(isSafeCanonicalField)) {
      throw new AppError(
        400,
        "INVALID_INTERNAL_REQUEST",
        "Internal request contains invalid signing fields"
      );
    }

    const timestamp = Date.now().toString();
    const nonce = randomUUID();

    const bodyHash = createHash("sha256")
      .update(request.body ?? "")
      .digest("hex");

    const canonicalRequest = [
      request.method.toUpperCase(),
      request.path,
      timestamp,
      nonce,
      request.audience,
      request.tenantId,
      request.userId,
      bodyHash,
    ].join("\n");

    const signature = createHmac("sha256", secret)
      .update(canonicalRequest)
      .digest("hex");

    return {
      keyId,
      timestamp,
      nonce,
      signature,
      audience: request.audience,
      tenantId: request.tenantId,
      userId: request.userId,
    };
  }
}
