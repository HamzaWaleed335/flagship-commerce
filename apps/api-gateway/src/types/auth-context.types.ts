
import type { Role, Permission } from "./permission.types.js";

export interface AuthContext {
  userId: string;
  tenantId: string;
  roles: Role[];
  permissions: Permission[];
}
