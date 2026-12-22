/** The only two built-in customer roles (ADR-0011 section 2). Everything else is a custom role. */
export const TENANT_OWNER_ROLE = { key: "tenant_owner", name: "Tenant Owner" } as const;
export const OFFICE_OWNER_ROLE = { key: "office_owner", name: "Office Owner" } as const;

/** Keys only an owner holds: never offered to, or accepted on, a custom role (Qrew catalog `ownerOnly`). */
export const OWNER_ONLY_PERMISSION_KEYS: ReadonlySet<string> = new Set([
  "office.delete",
  "office.owner.manage",
  "office.owner.transfer",
  "tenant.office.assign_owner",
  "tenant.owner.manage",
  "tenant.owner.transfer",
]);
