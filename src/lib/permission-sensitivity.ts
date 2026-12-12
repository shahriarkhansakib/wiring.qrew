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
