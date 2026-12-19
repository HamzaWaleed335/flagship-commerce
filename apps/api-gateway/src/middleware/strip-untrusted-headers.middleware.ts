
import type { Request, Response, NextFunction } from "express";

const UNTRUSTED_IDENTITY_HEADERS = [
  "x-user-id",
  "x-tenant-id",
  "x-user-roles",
  "x-user-permissions",
  "x-authenticated-userid",
  "x-internal-user-id",
  "x-internal-tenant-id",
  "x-internal-roles",
  "x-internal-permissions",
  "x-internal-service",
  "x-service-name",
  "x-service-token",
] as const;

export function stripUntrustedHeaders(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  for (const header of UNTRUSTED_IDENTITY_HEADERS) {
    delete req.headers[header];
  }

  next();
}
