import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "../src/errors/app-error.js";
import { InternalServiceClient } from "../src/modules/internal-auth/internal-service-client.js";
import { InternalSignatureService } from "../src/modules/internal-auth/internal-signature.service.js";

describe("InternalServiceClient", () => {
  const createSignature = vi.fn();

  beforeEach(() => {
    createSignature.mockClear();
  });

  const signer = {
    createSignature,
  } as unknown as InternalSignatureService;

  const services = {
    catalog: {
      baseUrl: "http://localhost:3001",
      audience: "catalog-service",
    },
    order: {
      baseUrl: "http://localhost:3002",
      audience: "order-service",
    },
  };

  function createClient(fetchMock: typeof fetch) {
    return new InternalServiceClient({
      services,
      signer,
      fetchImpl: fetchMock,
      timeoutMs: 5000,
    });
  }

  function validSignature() {
    return {
      keyId: "gateway-2026-01",
      timestamp: "1766120000000",
      nonce: "123e4567-e89b-42d3-a456-426614174000",
      signature: "a".repeat(64),
      audience: "order-service",
      tenantId: "tenant-123",
      userId: "user-123",
    };
  }

  it("selects the configured service URL and audience", async () => {
    createSignature.mockReturnValue(validSignature());

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "order-1" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    const client = createClient(fetchMock);

    await client.request("order", {
      method: "POST",
      path: "/internal/orders",
      body: { productId: "product-1" },
      tenantId: "tenant-123",
      userId: "user-123",
    });

    expect(createSignature).toHaveBeenCalledWith({
      method: "POST",
      path: "/internal/orders",
      audience: "order-service",
      tenantId: "tenant-123",
      userId: "user-123",
      body: JSON.stringify({ productId: "product-1" }),
    });

    expect(fetchMock).toHaveBeenCalledOnce();

    const [url] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("http://localhost:3002/internal/orders");
  });

  it("sends the exact serialized body and signed headers", async () => {
    const signature = validSignature();
    createSignature.mockReturnValue(signature);

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const client = createClient(fetchMock);
    const body = { productId: "product-1", quantity: 2 };

    await client.request("order", {
      method: "POST",
      path: "/internal/orders",
      body,
      tenantId: "tenant-123",
      userId: "user-123",
    });

    const [, options] = fetchMock.mock.calls[0]!;

    expect(options?.body).toBe(JSON.stringify(body));

    const headers = new Headers(options?.headers);

    expect(headers.get("x-internal-key-id")).toBe(signature.keyId);
    expect(headers.get("x-internal-timestamp")).toBe(signature.timestamp);
    expect(headers.get("x-internal-nonce")).toBe(signature.nonce);
    expect(headers.get("x-internal-signature")).toBe(signature.signature);
    expect(headers.get("x-internal-audience")).toBe(signature.audience);
    expect(headers.get("x-internal-tenant-id")).toBe(signature.tenantId);
    expect(headers.get("x-internal-user-id")).toBe(signature.userId);
  });

  it("includes the query string in the signed path", async () => {
    createSignature.mockReturnValue(validSignature());

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const client = createClient(fetchMock);

    await client.request("catalog", {
      method: "GET",
      path: "/internal/products?page=2&limit=10",
      tenantId: "tenant-123",
      userId: "user-123",
    });

    expect(createSignature).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        path: "/internal/products?page=2&limit=10",
        audience: "catalog-service",
      })
    );
  });

  it("returns the downstream status and parsed JSON response", async () => {
    createSignature.mockReturnValue(validSignature());

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "order-1" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    );

    const client = createClient(fetchMock);

    const result = await client.request("order", {
      method: "POST",
      path: "/internal/orders",
      body: {},
      tenantId: "tenant-123",
      userId: "user-123",
    });

    expect(result).toEqual({
      status: 201,
      data: { id: "order-1" },
    });
  });

  it("rejects invalid paths before making an HTTP request", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const client = createClient(fetchMock);

    await expect(
      client.request("order", {
        method: "GET",
        path: "http://evil.example",
        tenantId: "tenant-123",
        userId: "user-123",
      })
    ).rejects.toBeInstanceOf(AppError);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(createSignature).not.toHaveBeenCalled();
  });

  it("converts downstream HTTP errors into AppError", async () => {
    createSignature.mockReturnValue(validSignature());

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: "Order rejected" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    );

    const client = createClient(fetchMock);

    await expect(
      client.request("order", {
        method: "POST",
        path: "/internal/orders",
        body: {},
        tenantId: "tenant-123",
        userId: "user-123",
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: "DOWNSTREAM_SERVICE_ERROR",
    });
  });

  it("converts network failures into AppError", async () => {
    createSignature.mockReturnValue(validSignature());

    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(
      new TypeError("fetch failed")
    );

    const client = createClient(fetchMock);

    await expect(
      client.request("order", {
        method: "GET",
        path: "/internal/orders",
        tenantId: "tenant-123",
        userId: "user-123",
      })
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "DOWNSTREAM_SERVICE_UNAVAILABLE",
    });
  });

  it("returns 504 when the downstream service times out", async () => {
    createSignature.mockReturnValue(validSignature());

    vi.useFakeTimers();

    try {
      const fetchMock = vi.fn<typeof fetch>().mockImplementation(
        (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              "abort",
              () => reject(new DOMException("Aborted", "AbortError")),
              { once: true }
            );
          })
      );

      const client = createClient(fetchMock);

      const assertion = expect(
        client.request("order", {
          method: "GET",
          path: "/internal/orders",
          tenantId: "tenant-123",
          userId: "user-123",
        })
      ).rejects.toMatchObject({
        statusCode: 504,
        code: "DOWNSTREAM_SERVICE_TIMEOUT",
      });

      await vi.advanceTimersByTimeAsync(5000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns null for an empty 204 response", async () => {
    createSignature.mockReturnValue(validSignature());

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, { status: 204 })
    );

    const client = createClient(fetchMock);

    const result = await client.request("order", {
      method: "DELETE",
      path: "/internal/orders/order-1",
      tenantId: "tenant-123",
      userId: "user-123",
    });

    expect(result).toEqual({
      status: 204,
      data: null,
    });
  });

  it("rejects malformed JSON returned by a downstream service", async () => {
    createSignature.mockReturnValue(validSignature());

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("{invalid-json", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const client = createClient(fetchMock);

    await expect(
      client.request("order", {
        method: "GET",
        path: "/internal/orders",
        tenantId: "tenant-123",
        userId: "user-123",
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: "DOWNSTREAM_INVALID_RESPONSE",
    });
  });

  it("does not follow downstream redirects", async () => {
    createSignature.mockReturnValue(validSignature());

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: "https://evil.example" },
      })
    );

    const client = createClient(fetchMock);

    await expect(
      client.request("order", {
        method: "GET",
        path: "/internal/orders",
        tenantId: "tenant-123",
        userId: "user-123",
      })
    ).rejects.toMatchObject({
      statusCode: 502,
      code: "DOWNSTREAM_SERVICE_ERROR",
    });

    const [, options] = fetchMock.mock.calls[0]!;
    expect(options?.redirect).toBe("error");
  });

  it.each([
    "http://evil.example",
    "//evil.example/steal",
    "/internal/../admin",
    "/internal/orders#fragment",
    "/internal\\orders",
    "/internal/orders\r\nx-test: injected",
  ])("rejects unsafe internal path: %s", async (path) => {
    const fetchMock = vi.fn<typeof fetch>();
const client = createClient(fetchMock);
await expect(
client.request("order", {
method: "GET",
path,
tenantId: "tenant-123",
userId: "user-123",
})
).rejects.toMatchObject({
statusCode: 400,
code: "INVALID_INTERNAL_PATH",
});
expect(fetchMock).not.toHaveBeenCalled();
expect(createSignature).not.toHaveBeenCalled();
});
});