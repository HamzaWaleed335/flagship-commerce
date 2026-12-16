
import { AuthorizationRepository } from "./authorization.repository.js";

import type {
  Permission,
  Role
} from "../../types/permission.types.js";

export class AuthorizationService {
  constructor(
    private readonly authorizationRepository =
      new AuthorizationRepository()
  ) {}

  async getEffectivePermissions(
    tenantId: string,
    userId: string,
    roles: Role[]
  ): Promise<Set<Permission>> {
    const rolePermissionLists = await Promise.all(
      roles.map((role) =>
        this.authorizationRepository.getRolePermissions(role)
      )
    );

    const additionalPermissions =
      await this.authorizationRepository.getUserPermissionGrants(
        tenantId,
        userId
      );

    return new Set([
      ...rolePermissionLists.flat(),
      ...additionalPermissions
    ]);
  }

  async hasPermissions(
    tenantId: string,
    userId: string,
    roles: Role[],
    requiredPermissions: Permission[]
  ): Promise<boolean> {
    const effectivePermissions =
      await this.getEffectivePermissions(
        tenantId,
        userId,
        roles
      );

    return requiredPermissions.every((permission) =>
      effectivePermissions.has(permission)
    );
  }
}
