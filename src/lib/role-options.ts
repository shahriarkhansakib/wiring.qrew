/** A member may hold no role at all; selects and badges say so. */
export const NO_ROLE_LABEL = "No role";

export interface RoleOption {
  value: string;
  label: string;
}

/**
 * The options of a member's role select: "No role" (`""`) and every role that may be given. A
 * built-in owner role is never handed out by a select, so a member who holds one gets a locked
 * select that only names it.
 */
export function roleSelectState(
  roles: readonly { id: string; name: string; isSystem: boolean }[],
  currentRoleId?: string | null,
  currentRoleName?: string | null,
): { options: RoleOption[]; isOwner: boolean } {
  const current = roles.find((role) => role.id === currentRoleId);
  if (current?.isSystem) {
    return { options: [{ value: current.id, label: current.name }], isOwner: true };
  }
  const options = [
    { value: "", label: NO_ROLE_LABEL },
    ...roles.filter((role) => !role.isSystem).map((role) => ({ value: role.id, label: role.name })),
  ];
  // A held role the list does not carry is still named, never shown as "No role".
  if (currentRoleId && currentRoleName && !current) {
    options.push({ value: currentRoleId, label: currentRoleName });
  }
  return { options, isOwner: false };
}
