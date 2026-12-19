
export interface TenantMembership {
  userId: string;
  tenantId: string;
  status: "active" | "suspended" | "revoked";
}
