
import type { Request, Response, NextFunction } from "express";

import { AppError } from "../errors/app-error.js";
import type { Permission } from "../types/permission.types.js";

export function authorizePermissions(...requiredPermissions: Permission[]) {
  if (requiredPermissions.length === 0) {
    throw new Error("At least one permission must be provided");
  }

  return (
    req: Request,
    _res: Response,
    next: NextFunction
  ): void => {
    try {
      const authContext = req.authContext;

      if (!authContext) {
        throw new AppError(
          500,
          "AUTH_CONTEXT_UNAVAILABLE",
          "Authorization context is unavailable"
        );
      }

      const hasPermissions = requiredPermissions.every((permission) =>
        authContext.permissions.includes(permission)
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
