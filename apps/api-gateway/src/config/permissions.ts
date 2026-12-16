
import type { Permission, Role } from "../types/permission.types.js";

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  merchant: [
    "products.read",
    "products.create",
    "products.update",
    "orders.read",
    "orders.update"
  ],

  customer: [
    "products.read",
    "orders.read"
  ],

  admin: [
    "products.read",
    "products.create",
    "products.update",
    "products.delete",
    "orders.read",
    "orders.update",
    "reports.export"
  ]
};

// Temporary development data.
// Later, individual grants will come from the database.
export const USER_PERMISSION_GRANTS: Record<
  string,
  readonly Permission[]
> = {
  "tenant-123:user-123": ["reports.export"]
};
