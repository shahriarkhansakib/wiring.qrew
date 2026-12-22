/** Default English domain vocabulary used across all Qrew user-facing copy. */
export const DEFAULT_TERMS = {
  tenant: "tenant",
  tenants: "tenants",
  office: "office",
  offices: "offices",
  member: "member",
  members: "members",
} as const;

export type TermKey = keyof typeof DEFAULT_TERMS;
export type BaseTermKey = "tenant" | "office" | "member";
export type TermOverrides = Partial<Record<TermKey, string>>;

export interface TermsDictionary extends Record<TermKey, string> {
  readonly Tenant: string;
  readonly Tenants: string;
  readonly Office: string;
  readonly Offices: string;
  readonly Member: string;
  readonly Members: string;
}

export interface GetTermOptions {
  count?: number;
  capitalize?: boolean;
  overrides?: TermOverrides;
  dictionary?: TermsDictionary;
}

const VALID_TERM_KEYS: ReadonlySet<string> = new Set<TermKey>([
  "tenant",
  "tenants",
  "office",
  "offices",
  "member",
  "members",
]);

const TERM_PAIRS: Readonly<Record<TermKey, { singular: TermKey; plural: TermKey }>> = {
  tenant: { singular: "tenant", plural: "tenants" },
  tenants: { singular: "tenant", plural: "tenants" },
  office: { singular: "office", plural: "offices" },
  offices: { singular: "office", plural: "offices" },
  member: { singular: "member", plural: "members" },
  members: { singular: "member", plural: "members" },
};

function cleanTermValue(value: string | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Capitalizes the first Unicode code point while keeping the rest untouched. */
export function capitalizeTerm(value: string): string {
  const chars = Array.from(value);
  if (chars.length === 0) return "";
  return `${chars[0].toLocaleUpperCase()}${chars.slice(1).join("")}`;
}

function pluralizeTermWord(singular: string): string {
  if (/(?:s|x|z|ch|sh)$/i.test(singular)) return `${singular}es`;
  if (/[^aeiou]y$/i.test(singular)) return `${singular.slice(0, -1)}ies`;
  return `${singular}s`;
}

function resolvePair(
  singularKey: BaseTermKey,
  pluralKey: TermKey,
  overrides: TermOverrides
): [string, string] {
  const overrideSingular = cleanTermValue(overrides[singularKey]);
  const overridePlural = cleanTermValue(overrides[pluralKey]);
  const singular = overrideSingular ?? DEFAULT_TERMS[singularKey];
  const plural =
    overridePlural ??
    (overrideSingular ? pluralizeTermWord(overrideSingular) : DEFAULT_TERMS[pluralKey]);
  return [singular, plural];
}

/** Builds a complete `TermsDictionary` (with capitalized forms) from defaults + optional overrides. */
export function buildTerms(overrides: TermOverrides = {}): TermsDictionary {
  const [tenant, tenants] = resolvePair("tenant", "tenants", overrides);
  const [office, offices] = resolvePair("office", "offices", overrides);
  const [member, members] = resolvePair("member", "members", overrides);

  return {
    tenant,
    tenants,
    office,
    offices,
    member,
    members,
    Tenant: capitalizeTerm(tenant),
    Tenants: capitalizeTerm(tenants),
    Office: capitalizeTerm(office),
    Offices: capitalizeTerm(offices),
    Member: capitalizeTerm(member),
    Members: capitalizeTerm(members),
  };
}

function toLowerTermWord(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  // Preserve all-caps acronyms (e.g. "HQ", "ID") while lowercasing title-cased words ("Branch" -> "branch").
  if (trimmed.length > 1 && trimmed === trimmed.toLocaleUpperCase()) {
    return trimmed;
  }
  const chars = Array.from(trimmed);
  return `${chars[0].toLocaleLowerCase()}${chars.slice(1).join("")}`;
}

export interface EffectiveTermsLike {
  readonly tenant: { readonly singular: string; readonly plural: string };
  readonly office: { readonly singular: string; readonly plural: string };
  readonly member: { readonly singular: string; readonly plural: string };
}

/**
 * Converts Qrew's `EffectiveTerms` (title-cased `{ singular, plural }` pairs)
 * into a full `TermsDictionary` preserving capitalized forms and acronyms.
 */
export function buildTermsFromEffectiveTerms(effectiveTerms: EffectiveTermsLike): TermsDictionary {
  const tenantSing = toLowerTermWord(effectiveTerms.tenant.singular) || DEFAULT_TERMS.tenant;
  const tenantPlur = toLowerTermWord(effectiveTerms.tenant.plural) || DEFAULT_TERMS.tenants;
  const officeSing = toLowerTermWord(effectiveTerms.office.singular) || DEFAULT_TERMS.office;
  const officePlur = toLowerTermWord(effectiveTerms.office.plural) || DEFAULT_TERMS.offices;
  const memberSing = toLowerTermWord(effectiveTerms.member.singular) || DEFAULT_TERMS.member;
  const memberPlur = toLowerTermWord(effectiveTerms.member.plural) || DEFAULT_TERMS.members;

  return {
    tenant: tenantSing,
    tenants: tenantPlur,
    office: officeSing,
    offices: officePlur,
    member: memberSing,
    members: memberPlur,
    Tenant: effectiveTerms.tenant.singular.trim() || capitalizeTerm(tenantSing),
    Tenants: effectiveTerms.tenant.plural.trim() || capitalizeTerm(tenantPlur),
    Office: effectiveTerms.office.singular.trim() || capitalizeTerm(officeSing),
    Offices: effectiveTerms.office.plural.trim() || capitalizeTerm(officePlur),
    Member: effectiveTerms.member.singular.trim() || capitalizeTerm(memberSing),
    Members: effectiveTerms.member.plural.trim() || capitalizeTerm(memberPlur),
  };
}

/** Default terms dictionary imported directly by config helpers and static UI modules. */
export const terms: TermsDictionary = buildTerms();

/**
 * Resolves a single UI term with optional count-based pluralization, capitalization, and overrides.
 * Throws a `RangeError` for unknown keys so typos fail immediately in tests and screens.
 */
export function getTerm(key: TermKey, options: GetTermOptions = {}): string {
  if (typeof key !== "string" || !VALID_TERM_KEYS.has(key)) {
    throw new RangeError(`Unknown term key: "${String(key)}"`);
  }

  const dict = options.overrides
    ? buildTerms(options.overrides)
    : (options.dictionary ?? terms);

  const effectiveKey =
    options.count === undefined
      ? key
      : options.count === 1
        ? TERM_PAIRS[key].singular
        : TERM_PAIRS[key].plural;

  const value = dict[effectiveKey];
  return options.capitalize ? capitalizeTerm(value) : value;
}

/** Prefixes `word` with the right indefinite article (`"an office"`, `"a branch"`). */
export function withArticle(word: string): string {
  return `${/^[aeiou]/i.test(word.trim()) ? "an" : "a"} ${word}`;
}

/** Formats `<count> <singular|plural term>` (e.g. `"1 Office"`, `"2 Offices"`). */
export function formatTermCount(
  count: number,
  key: TermKey,
  options: Omit<GetTermOptions, "count"> = {}
): string {
  if (typeof count !== "number" || !Number.isFinite(count)) {
    throw new RangeError(`Invalid term count: ${String(count)}`);
  }
  return `${count} ${getTerm(key, { ...options, count })}`;
}
