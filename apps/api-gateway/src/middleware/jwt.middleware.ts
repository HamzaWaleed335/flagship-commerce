
import type { Request, Response, NextFunction } from "express";
import { importSPKI, jwtVerify } from "jose";

import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import type { AuthenticatedUser } from "../types/auth.types.js";
import { errors as joseErrors } from "jose";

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
  );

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
      !payload.roles.every(
        (role): role is string =>
          typeof role === "string" && role.trim().length > 0
      )
    ) {
      throw new AppError(
        401,
        "INVALID_TOKEN_CLAIMS",
        "Invalid authentication token"
      );
    }

    req.user = {
      userId: payload.sub,
      tenantId: payload.tenantId,
      roles: payload.roles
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

    // Unexpected server-side errors must remain server errors.
    next(error);
  }

    
  }

