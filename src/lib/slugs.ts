/**
 * Tenant and office slugs, the only readable identifiers in routes. Data and API calls use ids;
 * a slug is resolved to an id at the route boundary (route-resolver.ts). Rules for the backend
 * are in src/contracts/AGENTS.md ("Slugs and ids").
 */

/** Unique across the platform. The brand stops an id being passed where a route needs a slug. */
export type TenantSlug = string & { readonly __brand: "TenantSlug" };
/** Unique within its tenant. */
export type OfficeSlug = string & { readonly __brand: "OfficeSlug" };

export const SLUG_MIN_LENGTH = 2;
export const SLUG_MAX_LENGTH = 63;

/** Lowercase letters, digits and single hyphens. May return "" (nothing usable in `value`). */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/, "");
}

/** The slug for `name`, falling back to `fallback` and appending -2, -3, ... on a clash. */
export function uniqueSlug(name: string, fallback: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const slug = slugify(name);
  const base = slug.length >= SLUG_MIN_LENGTH ? slug : fallback;
  let candidate = base;
  for (let n = 2; used.has(candidate); n += 1) {
    const suffix = `-${n}`;
    candidate = `${base.slice(0, SLUG_MAX_LENGTH - suffix.length).replace(/-+$/, "")}${suffix}`;
  }
  return candidate;
}
