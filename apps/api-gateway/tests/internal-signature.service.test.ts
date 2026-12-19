
import { describe, expect, it } from "vitest";

import { InternalSignatureService } from "../src/modules/internal-auth/internal-signature.service.js";
import { InternalSignatureVerificationService } from "../src/modules/internal-auth/internal-signature-verification.service.js";

describe("Internal service signatures", () => {
  const signer = new InternalSignatureService();
  const verifier = new InternalSignatureVerificationService();

  const request = {
    method: "POST",
    path: "/internal/orders",
    audience: "order-service",
    tenantId: "tenant-123",
    userId: "user-123",
    body: JSON.stringify({
      orderId: "order-123",
      tenantId: "tenant-123",
    }),
  };

  it("should accept a valid signed request", () => {
    const headers = signer.createSignature(request);

    expect(verifier.verify(request, headers)).toBe(true);
  });

  it("should reject a modified HTTP method", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(
        { ...request, method: "GET" },
        headers,
      ),
    ).toBe(false);
  });

  it("should reject a modified request path", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(
        { ...request, path: "/internal/payments" },
        headers,
      ),
    ).toBe(false);
  });

  it("should reject a modified request body", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(
        { ...request, body: JSON.stringify({ orderId: "modified" }) },
        headers,
      ),
    ).toBe(false);
  });

  it("should reject a modified audience", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(request, {
        ...headers,
        audience: "catalog-service",
      }),
    ).toBe(false);
  });

  it("should reject a modified tenant ID", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(request, {
        ...headers,
        tenantId: "tenant-456",
      }),
    ).toBe(false);
  });

  it("should reject a modified user ID", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(request, {
        ...headers,
        userId: "user-456",
      }),
    ).toBe(false);
  });

  it("should reject a missing audience", () => {
    const headers = signer.createSignature(request);
    const { audience: _audience, ...incompleteHeaders } = headers;

    expect(
      verifier.verify(
        request,
        incompleteHeaders as typeof headers,
      ),
    ).toBe(false);
  });

  it("should reject a missing tenant ID", () => {
    const headers = signer.createSignature(request);
    const { tenantId: _tenantId, ...incompleteHeaders } = headers;

    expect(
      verifier.verify(
        request,
        incompleteHeaders as typeof headers,
      ),
    ).toBe(false);
  });

  it("should reject a missing user ID", () => {
    const headers = signer.createSignature(request);
    const { userId: _userId, ...incompleteHeaders } = headers;

    expect(
      verifier.verify(
        request,
        incompleteHeaders as typeof headers,
      ),
    ).toBe(false);
  });

  it("should reject an unknown key ID", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(request, {
        ...headers,
        keyId: "unknown-key",
      }),
    ).toBe(false);
  });

  it("should reject an expired timestamp", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(request, {
        ...headers,
        timestamp: "0",
      }),
    ).toBe(false);
  });

  it("should reject a malformed signature", () => {
    const headers = signer.createSignature(request);

    expect(
      verifier.verify(request, {
        ...headers,
        signature: "invalid",
      }),
    ).toBe(false);
  });
});
