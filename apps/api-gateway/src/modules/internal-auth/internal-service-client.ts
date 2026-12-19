
import { AppError } from "../../errors/app-error.js";
import { InternalSignatureService } from "./internal-signature.service.js";

import type {
  InternalServiceName,
  InternalServiceRequest,
  InternalServiceResponse,
} from "./internal-service.types.js";

interface ServiceConfig {
  baseUrl: string;
  audience: string;
}

interface InternalServiceClientOptions {
  services: Record<InternalServiceName, ServiceConfig>;
  signer: InternalSignatureService;
  fetchImpl?: typeof fetch;
  timeoutMs: number;
}
function isSafeInternalPath(path: string): boolean {
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("#") ||
    /[\u0000-\u001F\u007F]/.test(path)
  ) {
    return false;
  }

  // Validate the pathname separately; query parameters may contain dots.
  const rawPathname = path.split("?")[0] ?? "";

  let decodedPathname: string;

  try {
    decodedPathname = decodeURIComponent(rawPathname);
  } catch {
    // Reject malformed percent-encoding.
    return false;
  }

  if (
    decodedPathname.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(decodedPathname)
  ) {
    return false;
  }

  // Reject traversal, including percent-encoded dot segments.
  return !decodedPathname
    .split("/")
    .some((segment) => segment === "." || segment === "..");
}
export class InternalServiceClient {
  private readonly services: Record<InternalServiceName, ServiceConfig>;
  private readonly signer: InternalSignatureService;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: InternalServiceClientOptions) {
    this.services = options.services;
    this.signer = options.signer;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs;

    if (!Number.isInteger(this.timeoutMs) || this.timeoutMs < 100) {
      throw new Error("Internal service timeout must be at least 100ms");
    }

    for (const service of Object.values(this.services)) {
      const url = new URL(service.baseUrl);

      if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error("Unsupported internal service URL protocol");
      }

      if (url.username || url.password || url.search || url.hash) {
        throw new Error("Invalid internal service base URL");
      }

      if (!service.audience.trim()) {
        throw new Error("Internal service audience is required");
      }
    }
  }

  async request<T = unknown>(
    serviceName: InternalServiceName,
    request: InternalServiceRequest
  ): Promise<InternalServiceResponse<T>> {
    const service = this.services[serviceName];

    if (!service) {
      throw new AppError(
        500,
        "UNKNOWN_INTERNAL_SERVICE",
        "Internal service configuration is unavailable"
      );
    }

    const { method, path, tenantId, userId } = request;

    if (!isSafeInternalPath(path)) {
  throw new AppError(
    400,
    "INVALID_INTERNAL_PATH",
    "Internal service path is invalid"
  );
}

    let targetUrl: URL;

    try {
      targetUrl = new URL(path, service.baseUrl);

      const baseUrl = new URL(service.baseUrl);

      if (
        targetUrl.origin !== baseUrl.origin ||
        !targetUrl.pathname.startsWith(baseUrl.pathname)
      ) {
        throw new Error("Path escaped configured service destination");
      }
    } catch {
      throw new AppError(
        400,
        "INVALID_INTERNAL_PATH",
        "Internal service path is invalid"
      );
    }

    let serializedBody: string | undefined;

    if (request.body !== undefined) {
      try {
        serializedBody = JSON.stringify(request.body);
      } catch {
        throw new AppError(
          400,
          "INVALID_INTERNAL_BODY",
          "Internal request body cannot be serialized"
        );
      }

      if (serializedBody === undefined) {
        throw new AppError(
          400,
          "INVALID_INTERNAL_BODY",
          "Internal request body cannot be serialized"
        );
      }
    }

    const signed = this.signer.createSignature({
      method,
      path: `${targetUrl.pathname}${targetUrl.search}`,
      audience: service.audience,
      tenantId,
      userId,
      body: serializedBody ?? "",
    });

    const headers = new Headers({
      "x-internal-key-id": signed.keyId,
      "x-internal-timestamp": signed.timestamp,
      "x-internal-nonce": signed.nonce,
      "x-internal-signature": signed.signature,
      "x-internal-audience": signed.audience,
      "x-internal-tenant-id": signed.tenantId,
      "x-internal-user-id": signed.userId,
    });

    if (serializedBody !== undefined) {
      headers.set("Content-Type", "application/json");
    }

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.timeoutMs
    );

    try {
                    const fetchOptions: RequestInit = {
                        method,
                        headers,
                        signal: controller.signal,
                        redirect: "error",
                        };

                        if (
                        method !== "GET" &&
                        method !== "DELETE" &&
                        serializedBody !== undefined
                        ) {
                        fetchOptions.body = serializedBody;
                        }

                    const response = await this.fetchImpl(targetUrl, fetchOptions);

                    const contentType = response.headers.get("content-type") ?? "";

                    let data: unknown = null;

                    if (contentType.includes("application/json")) {
  try {
    data = await response.json();
  } catch {
    throw new AppError(
      502,
      "DOWNSTREAM_INVALID_RESPONSE",
      "Internal service returned an invalid JSON response"
    );
  }
                        } else if (response.status !== 204) {
                        data = await response.text();
                        }

                    if (!response.ok) {
                        throw new AppError(
                        502,
                        "DOWNSTREAM_SERVICE_ERROR",
                        "Internal service returned an unsuccessful response"
                        );
                    }

                    return {
                        status: response.status,
                        data: data as T,
                    };
    } catch (error) {
                            if (error instanceof AppError) {
                            throw error;
                    }

                            if (controller.signal.aborted) {
                                throw new AppError(
                                504,
                                "DOWNSTREAM_SERVICE_TIMEOUT",
                                "Internal service request timed out"
                                );
                            }

      throw new AppError(
        503,
        "DOWNSTREAM_SERVICE_UNAVAILABLE",
        "Internal service is temporarily unavailable"
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}
