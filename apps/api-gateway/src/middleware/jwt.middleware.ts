
import type { Request, Response, NextFunction } from "express";
import {
  importSPKI,
  jwtVerify,
  errors as joseErrors
} from "jose";

import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import type { AuthenticatedUser } from "../types/auth.types.js";
import { isRole } from "../types/permission.types.js";

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

let verificationKeyPromise: ReturnType<typeof importSPKI> | undefined;

function getVerificationKey() {
  if (!env.JWT_PUBLIC_KEY_BASE64) {
    throw new AppError(
      503,
      "AUTHENTICATION_NOT_CONFIGURED",
      "Authentication is not configured"
    );
  }

  verificationKeyPromise ??= importSPKI(
    Buffer.from(env.JWT_PUBLIC_KEY_BASE64, "base64").toString("utf8"),
    "RS256"
  ).catch(() => {
    verificationKeyPromise = undefined;

    throw new AppError(
      500,
      "AUTHENTICATION_KEY_INVALID",
      "Authentication service configuration error"
    );
  });

  return verificationKeyPromise;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      throw new AppError(
        401,
        "MISSING_AUTH_TOKEN",
        "Authentication required"
      );
    }

    const token = authorization.slice("Bearer ".length).trim();

    if (!token) {
      throw new AppError(
        401,
        "INVALID_AUTH_TOKEN",
        "Invalid authentication token"
      );
    }

    if (!env.JWT_ISSUER || !env.JWT_AUDIENCE) {
      throw new AppError(
        503,
        "AUTHENTICATION_NOT_CONFIGURED",
        "Authentication is not configured"
      );
    }

    const key = await getVerificationKey();

    const { payload } = await jwtVerify(token, key, {
      algorithms: ["RS256"],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE
    });

    if (
      typeof payload.sub !== "string" ||
      payload.sub.trim().length === 0 ||
      typeof payload.tenantId !== "string" ||
      payload.tenantId.trim().length === 0 ||
      !Array.isArray(payload.roles) ||
      payload.roles.length === 0 ||
      !payload.roles.every(isRole)
    ) {
      throw new AppError(
        401,
        "INVALID_TOKEN_CLAIMS",
        "Invalid authentication token"
      );
    }

    const roles = payload.roles.filter(isRole);

    req.user = {
      userId: payload.sub,
      tenantId: payload.tenantId,
      roles
    };

    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }

    if (error instanceof joseErrors.JOSEError) {
      next(
        new AppError(
          401,
          "INVALID_AUTH_TOKEN",
          "Invalid or expired authentication token"
        )
      );
      return;
    }

    next(error);
  }
}
