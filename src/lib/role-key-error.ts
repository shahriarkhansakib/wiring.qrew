/**
 * Qrew refuses a role's short name with a `409` that names no field, so the code says which it is.
 * `undefined` when the error is about something else.
 */
export function roleKeyError(code: string): string | undefined {
  if (code === "ROLE_KEY_EXISTS") return "This short name is already used. Choose another.";
  if (code === "RESERVED_ROLE_KEY") {
    return "This short name belongs to a built-in role. Choose another.";
  }
  return undefined;
}
