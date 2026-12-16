
import type { Request, Response, NextFunction } from "express";

import { AppError } from "../errors/app-error.js";
import { AuthorizationService } from "../modules/auth/authorization.service.js";

import type {
  Permission,
  Role
} from "../types/permission.types.js";

const authorizationService = new AuthorizationService();

export function authorizePermissions(...requiredPermissions: Permission[]) {
  if (requiredPermissions.length === 0) {
    throw new Error("At least one permission must be provided");
  }

  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(
          401,
          "AUTHENTICATION_REQUIRED",
          "Authentication required"
        );
      }

      const hasPermissions =
        await authorizationService.hasPermissions(
          req.user.tenantId,
          req.user.userId,
          req.user.roles,
          requiredPermissions
        );

      if (!hasPermissions) {
        throw new AppError(
          403,
          "INSUFFICIENT_PERMISSIONS",
          "You do not have permission to perform this action"
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
