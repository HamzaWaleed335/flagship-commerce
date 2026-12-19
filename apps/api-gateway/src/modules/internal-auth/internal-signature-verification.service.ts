
import {
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import { env } from "../../config/env.js";

export interface InternalVerificationHeaders {
  keyId: string;
  timestamp: string;
  nonce: string;
  signature: string;
  audience: string;
  tenantId: string;
  userId: string;
}

export interface InternalVerificationRequest {
  method: string;
  path: string;
  body?: string;
  audience: string;
  tenantId: string;
  userId: string;
}

function isSafeCanonicalField(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 512 &&
    !/[\r\n]/.test(value)
  );

}

export class InternalSignatureVerificationService {
  private readonly allowedClockSkewMs = 30_000;

  verify(
    request: InternalVerificationRequest,
    headers: InternalVerificationHeaders
  ): boolean {
    const secret = env.internalServiceKeys[headers.keyId];

    if (!secret) {
      return false;
    }

    if (
      !/^\d{13}$/.test(headers.timestamp) ||
      !/^[0-9a-f-]{36}$/i.test(headers.nonce) ||
      !/^[0-9a-f]{64}$/i.test(headers.signature)
    ) {
      return false;
    }

    const fields = [
      request.method,
      request.path,
      headers.audience,
      headers.tenantId,
      headers.userId,
    ];

    if (!fields.every(isSafeCanonicalField)) {
      return false;
    }

    const timestamp = Number(headers.timestamp);

    if (
      !Number.isSafeInteger(timestamp) ||
      Math.abs(Date.now() - timestamp) > this.allowedClockSkewMs
    ) {
      return false;
    }

    const bodyHash = createHash("sha256")
      .update(request.body ?? "")
      .digest("hex");

    const canonicalRequest = [
  request.method.toUpperCase(),
  request.path,
  headers.timestamp,
  headers.nonce,
  headers.audience,
  headers.tenantId,
  headers.userId,
  bodyHash
].join("\n");

    const expectedSignature = createHmac("sha256", secret)
      .update(canonicalRequest)
      .digest();

    const suppliedSignature = Buffer.from(headers.signature, "hex");

    if (expectedSignature.length !== suppliedSignature.length) {
      return false;
    }

    return timingSafeEqual(expectedSignature, suppliedSignature);
  }
}
