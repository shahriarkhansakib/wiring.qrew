/** Equal as data: the order of an object's keys does not count, because the database reorders them. */
export const canonicalJson = (value: unknown): string =>
  JSON.stringify(value, (_key, part: unknown) =>
    part && typeof part === "object" && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => a.localeCompare(b)))
      : part,
  );

export const sameData = (a: unknown, b: unknown): boolean => canonicalJson(a) === canonicalJson(b);
