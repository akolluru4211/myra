export const ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN", "FOUNDER"] as const;

export function hasAdminRole(role: unknown): boolean {
  return typeof role === "string" && ADMIN_ROLES.some(allowed => allowed === role.toUpperCase());
}
