
import type { Request, Response, NextFunction } from "express";

import { AppError } from "../errors/app-error.js";
import type { TenantContext } from "../types/tenant.types.js";

declare global {
  namespace Express {
    interface Request {
      tenant?: TenantContext;
    }
  }
}

export function resolveTenant(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const authenticatedUser = req.user;

  if (!authenticatedUser) {
    next(
      new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication required"
      )
    );
    return;
  }

  const tenantId = authenticatedUser.tenantId;

  if (!tenantId) {
    next(
      new AppError(
        403,
        "TENANT_CONTEXT_MISSING",
        "Tenant context is required"
      )
    );
    return;
  }

  req.tenant = { tenantId };

  next();
}
