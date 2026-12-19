
import type { AuthenticatedUser } from "./auth.types.js";
import type { AuthContext } from "./auth-context.types.js";
import type { TenantContext } from "./tenant.types.js";
import type { InternalAuthContext } from "./internal-auth.types.js";

declare module "http" {
  interface IncomingMessage {
    rawBody?: Buffer;
  }
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      tenant?: TenantContext;
      authContext?: AuthContext;
      rawBody?: Buffer;
      internalAuth?: InternalAuthContext;
    }
  }
}

export {};
