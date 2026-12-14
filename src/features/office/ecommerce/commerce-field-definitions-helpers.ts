/**
 * Field definitions are a secondary read: a member may list products or customers without
 * `office.custom_field.read`. Their failure hides custom fields, never the screen.
 */
export function areFieldDefinitionsUnavailable(query: {
  readonly isError: boolean;
  readonly data: unknown;
}): boolean {
  return query.isError && query.data === undefined;
}

/**
 * Error targets a form can show. Without definitions there are no `fields.*` inputs, so those
 * server messages must fall through to the form-level error.
 */
export function renderedErrorTargets(
  targets: readonly string[],
  fieldsUnavailable: boolean
): string[] {
  return targets.filter((target) => !fieldsUnavailable || !target.includes("fields."));
}
