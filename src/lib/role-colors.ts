export const ROLE_COLOR_PALETTE = [
  "#5865f2",
  "#57f287",
  "#fee75c",
  "#eb459e",
  "#ed4245",
  "#3ba55c",
  "#faa61a",
  "#9b59b6",
  "#1abc9c",
  "#e67e22",
] as const;

/** Deterministic role badge color derived from a role key (Qrew's RoleDto has no color field). */
export function roleColorFromKey(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return ROLE_COLOR_PALETTE[hash % ROLE_COLOR_PALETTE.length] ?? ROLE_COLOR_PALETTE[0];
}
