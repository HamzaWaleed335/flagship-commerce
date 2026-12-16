
import type { Request, Response, NextFunction } from "express";
import { AppError } from "../errors/app-error.js";

export function authorizeRoles(...allowedRoles: string[]) {
  if (allowedRoles.length === 0) {
    throw new Error("At least one allowed role must be provided");
  }

  return (
    req: Request,
    _res: Response,
    next: NextFunction
  ): void => {
    if (!req.user) {
      next(
        new AppError(
          401,
          "AUTHENTICATION_REQUIRED",
          "Authentication required"
        )
      );
      return;
    }

    const hasRequiredRole = req.user.roles.some((role) =>
      allowedRoles.includes(role)
    );

    if (!hasRequiredRole) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to access this resource"
        )
      );
      return;
    }

    next();
  };
}
