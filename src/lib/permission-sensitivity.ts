const SENSITIVE_ACTION_SUFFIXES = [
  ".delete",
  ".remove",
  ".transfer",
  ".grant_permission",
  ".disburse",
  ".refund",
  ".void",
  ".revoke",
  ".suspend",
  ":manage",
  ":delete",
] as const;

/**
 * Identifies high-privilege or destructive permission keys so role builders can flag them
 * visually before an admin grants them to a custom role.
 */
export function isSensitivePermissionKey(key: string): boolean {
  const lower = key.trim().toLowerCase();
  return SENSITIVE_ACTION_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

/**
 * What a person reads for a permission. Clients never see the key, so a permission without a
 * description falls back to words made from it: `office.wallet.settle` reads "Wallet: settle".
 */
export function permissionLabel(permission: { key: string; description?: string | null }): string {
  const description = permission.description?.trim();
  if (description) return description;
  const words = permission.key.split(".").map((part) => part.replace(/_/g, " "));
  const action = words.pop() ?? "";
  const subject = words.length > 1 ? words.slice(1).join(" ") : words.join(" ");
  const label = subject ? `${subject}: ${action}` : action;
  return label.charAt(0).toUpperCase() + label.slice(1);
}
