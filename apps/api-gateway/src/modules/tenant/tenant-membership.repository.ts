
import type { TenantMembership } from "../../types/tenant-membership.types.js";

const TENANT_MEMBERSHIPS: TenantMembership[] = [
  {
    userId: "user-123",
    tenantId: "tenant-123",
    status: "active"
  },
  {
    userId: "user-456",
    tenantId: "tenant-123",
    status: "active"
  },
  {
    userId: "user-123",
    tenantId: "tenant-456",
    status: "revoked"
  }
];

export class TenantMembershipRepository {
  async findMembership(
    userId: string,
    tenantId: string
  ): Promise<TenantMembership | null> {
    return (
      TENANT_MEMBERSHIPS.find(
        (membership) =>
          membership.userId === userId &&
          membership.tenantId === tenantId
      ) ?? null
    );
  }
}
