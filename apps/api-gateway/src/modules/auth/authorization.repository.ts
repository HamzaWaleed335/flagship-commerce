
import {
  ROLE_PERMISSIONS,
  USER_PERMISSION_GRANTS
} from "../../config/permissions.js";

import type {
  Permission,
  Role
} from "../../types/permission.types.js";

export class AuthorizationRepository {
  async getRolePermissions(
    role: Role
  ): Promise<readonly Permission[]> {
    return ROLE_PERMISSIONS[role] ?? [];
  }

  async getUserPermissionGrants(
    tenantId: string,
    userId: string
  ): Promise<readonly Permission[]> {
    const userKey = `${tenantId}:${userId}`;

    return USER_PERMISSION_GRANTS[userKey] ?? [];
  }
}
