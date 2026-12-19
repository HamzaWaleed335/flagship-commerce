
import type { AuthenticatedUser } from "./auth.types.js";
import type { AuthContext } from "./auth-context.types.js";
import type { TenantContext } from "./tenant.types.js";

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      tenant?: TenantContext;
      authContext?: AuthContext;
    }
  }
}

export {};
