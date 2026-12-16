
export const ROLES = [
  "merchant",
  "customer",
  "admin"
] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return (
    typeof value === "string" &&
    ROLES.some((role) => role === value)
  );
}

export type Permission =
  | "products.read"
  | "products.create"
  | "products.update"
  | "products.delete"
  | "orders.read"
  | "orders.update"
  | "reports.export";
