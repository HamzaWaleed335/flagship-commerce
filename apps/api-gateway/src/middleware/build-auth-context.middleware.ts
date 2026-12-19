
import type { Request, Response, NextFunction } from "express";

import { AppError } from "../errors/app-error.js";
import { AuthorizationService } from "../modules/auth/authorization.service.js";

const authorizationService = new AuthorizationService();

export async function buildAuthContext(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = req.user;
    const tenant = req.tenant;

    if (!user) {
      throw new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication required"
      );
    }

    if (!tenant) {
      throw new AppError(
        403,
        "TENANT_CONTEXT_MISSING",
        "Tenant context is required"
      );
    }

    if (user.tenantId !== tenant.tenantId) {
      throw new AppError(
        403,
        "TENANT_CONTEXT_MISMATCH",
        "Tenant context is invalid"
      );
    }

    const effectivePermissions =
      await authorizationService.getEffectivePermissions(
        tenant.tenantId,
        user.userId,
        user.roles
      );

    req.authContext = {
      userId: user.userId,
      tenantId: tenant.tenantId,
      roles: [...user.roles],
      permissions: [...effectivePermissions]
    };

    next();
  } catch (error) {
    next(error);
  }
}
