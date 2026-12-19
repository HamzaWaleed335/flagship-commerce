
import type { Request, Response, NextFunction } from "express";

import { AppError } from "../errors/app-error.js";
import { TenantMembershipService } from "../modules/tenant/tenant-membership.service.js";

const tenantMembershipService = new TenantMembershipService();

export async function resolveTenant(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authenticatedUser = req.user;

    if (!authenticatedUser) {
      throw new AppError(
        401,
        "AUTHENTICATION_REQUIRED",
        "Authentication required"
      );
    }

    const tenantId = authenticatedUser.tenantId;

    if (!tenantId) {
      throw new AppError(
        403,
        "TENANT_CONTEXT_MISSING",
        "Tenant context is required"
      );
    }

    const isActiveMember =
      await tenantMembershipService.isActiveMember(
        authenticatedUser.userId,
        tenantId
      );

    if (!isActiveMember) {
      throw new AppError(
        403,
        "TENANT_MEMBERSHIP_INVALID",
        "You do not have access to this tenant"
      );
    }

    req.tenant = { tenantId };

    next();
  } catch (error) {
    next(error);
  }
}
