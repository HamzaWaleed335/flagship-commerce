
import type { Role } from "./permission.types.js";

export interface AuthenticatedUser {
  userId: string;
  tenantId: string;
  roles: Role[];
}
