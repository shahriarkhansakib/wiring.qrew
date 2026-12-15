/**
 * ESLint rules for UI vocabulary in `src/features/` and `src/components/`:
 * - `qrew-terms/no-legacy-terms`: fails on new hard-coded `"shop"` or `"store"` UI copy.
 *   Product/commerce phrases on the allowlist (such as `"storefront"` or `"store pickup"`) and
 *   technical keys/paths are exempt.
 * - `qrew-terms/no-hardcoded-domain-terms`: fails on hard-coded `tenant(s)`, `office(s)` and
 *   `member(s)` UI copy. Use `useTerms()` / `terms` from `@/lib/terms` so the words can be renamed
 *   (#194). Phrases that are not our terms (such as `"Microsoft Office"`) are allowlisted.
 */

export const LEGACY_TERM_ALLOWLIST = [
  "google play store",
  "storefronts",
  "storefront",
  "store pickup",
  "in-store",
  "in store",
  "app store",
  "play store",
  "web store",
  "data store",
  "local store",
  "key-value store",
];

const ALLOWLIST_PATTERN = new RegExp(
  LEGACY_TERM_ALLOWLIST.map((phrase) =>
    phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"),
  ).join("|"),
  "gi",
);

const LEGACY_WORD_PATTERN = /\b(?:shops?|stores?)\b/gi;

/** Phrases where tenant/office/member is not our domain term. */
export const DOMAIN_TERM_ALLOWLIST = [
  "microsoft office",
  "office 365",
  "office365",
  "microsoft 365",
  "ms office",
  "office hours",
  "office suite",
  "multi-tenant",
  "tenant white-labeling",
];

const DOMAIN_ALLOWLIST_PATTERN = new RegExp(
  DOMAIN_TERM_ALLOWLIST.map((phrase) =>
    phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"),
  ).join("|"),
  "gi",
);

const DOMAIN_WORD_PATTERN = /\b(?:tenants?|offices?|members?)\b/gi;

const TECHNICAL_JSX_ATTRS = new Set([
  "className",
  "class",
  "id",
  "htmlFor",
  "href",
  "src",
  "to",
  "path",
  "key",
  "name",
  "type",
  "variant",
  "size",
  "icon",
  "role",
  "data-testid",
  "testId",
  "method",
  "action",
  "autoComplete",
  "inputMode",
]);

/** Returns all disallowed legacy `"shop"` / `"store"` words in `text` after allowlist stripping. */
export function findLegacyTerms(text) {
  if (typeof text !== "string" || text.trim().length === 0) return [];
  const trimmed = text.trim();
  // Skip URLs, paths, CSS custom properties, and single kebab/snake/dot tokens without whitespace.
  if (
    /^(?:\.{0,2}\/|@\/|https?:\/\/|--)/.test(trimmed) ||
    (!/\s/.test(trimmed) && /[-_./]/.test(trimmed))
  ) {
    return [];
  }
  const stripped = text.replace(ALLOWLIST_PATTERN, (m) => " ".repeat(m.length));
  return Array.from(stripped.matchAll(LEGACY_WORD_PATTERN), (m) => m[0]);
}

/**
 * Returns `{ word, index }` for every whole-word `tenant(s)` / `office(s)` / `member(s)` (any case)
 * left in `text` after allowlist stripping. Technical tokens are skipped: URLs, paths, `--css-vars`,
 * dotted / colon / underscored / slashed / multi-hyphen keys (`office.workspace.read`, `platform:tenants:read`, `member-toggle-task`)
 * and a lone lowercase or ALL-CAPS word (a type, key or formula token, not a label).
 */
export function matchDomainTerms(text) {
  if (typeof text !== "string" || text.trim().length === 0) return [];
  const trimmed = text.trim();
  if (
    /^(?:\.{0,2}\/|@\/|https?:\/\/|--)/.test(trimmed) ||
    (!/\s/.test(text) &&
      (/[\w][./][\w]|_|[\w]:[\w]/.test(trimmed) ||
        /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(trimmed) ||
        /^(?:[a-z]+|[A-Z][A-Z0-9]*)$/.test(trimmed)))
  ) {
    return [];
  }
  const stripped = text.replace(DOMAIN_ALLOWLIST_PATTERN, (m) => "\u0000".repeat(m.length));
  const found = [];
  for (const m of stripped.matchAll(DOMAIN_WORD_PATTERN)) {
    let start = m.index;
    while (start > 0 && !/\s/.test(stripped[start - 1])) start -= 1;
    let end = m.index + m[0].length;
    while (end < stripped.length && !/\s/.test(stripped[end])) end += 1;
    const token = stripped.slice(start, end);
    const technical =
      /[_/]/.test(token) || /[\w$}][.:][a-z$]/i.test(token) || (token.match(/-/g) ?? []).length >= 2;
    if (!technical) found.push({ word: m[0], index: m.index });
  }
  return found;
}

/** Returns the whole-word domain terms in `text` (see `matchDomainTerms`). */
export function findDomainTerms(text) {
  return matchDomainTerms(text).map((m) => m.word);
}

function isTechnicalContext(node) {
  let curr = node;
  while (curr && curr.parent) {
    const parent = curr.parent;
    if (
      (parent.type === "ImportDeclaration" ||
        parent.type === "ExportNamedDeclaration" ||
        parent.type === "ExportAllDeclaration" ||
        parent.type === "ImportExpression" ||
        parent.type === "TSImportType") &&
      (parent.source === curr || parent.argument === curr)
    ) {
      return true;
    }
    if (parent.type === "TSLiteralType" || parent.type === "TSEnumMember") {
      return true;
    }
    if (parent.type === "SwitchCase" && parent.test === curr) {
      return true;
    }
    if (
      parent.type === "BinaryExpression" &&
      (parent.operator === "===" ||
        parent.operator === "!==" ||
        parent.operator === "==" ||
        parent.operator === "!=")
    ) {
      return true;
    }
    if (parent.type === "Property" && parent.key === curr && !parent.computed) {
      return true;
    }
    if (parent.type === "MemberExpression" && parent.property === curr) {
      return true;
    }
    if (parent.type === "JSXAttribute") {
      const attrName =
        parent.name?.type === "JSXIdentifier" ? parent.name.name : null;
      return attrName !== null && TECHNICAL_JSX_ATTRS.has(attrName);
    }
    // Stop climbing once we hit JSXText/Property value/CallExpression/Return/JSXExpressionContainer
    if (
      parent.type === "JSXExpressionContainer" ||
      parent.type === "Property" ||
      parent.type === "CallExpression" ||
      parent.type === "ReturnStatement" ||
      parent.type === "VariableDeclarator"
    ) {
      break;
    }
    curr = parent;
  }
  return false;
}

export const rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      legacyUiTerm:
        'Avoid hard-coded UI term "{{term}}" when referring to a Tenant or Office. Use `useTerms()` (or `terms` in non-React modules) from `@/lib/terms` instead.',
    },
  },
  create(context) {
    function inspect(node, text) {
      if (isTechnicalContext(node)) return;
      const matches = findLegacyTerms(text);
      if (matches.length === 0) return;
      context.report({
        node,
        messageId: "legacyUiTerm",
        data: { term: matches[0] },
      });
    }

    return {
      JSXText(node) {
        inspect(node, node.value);
      },
      Literal(node) {
        if (typeof node.value !== "string") return;
        inspect(node, node.value);
      },
      TemplateElement(node) {
        inspect(node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};

export const domainTermsRule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      hardcodedDomainTerm:
        'Avoid hard-coded UI term "{{term}}". Use `useTerms()` (or `terms` in non-React modules) from `@/lib/terms` for tenant, office and member words.',
    },
  },
  create(context) {
    function inspect(node, text) {
      if (isTechnicalContext(node)) return;
      const matches = findDomainTerms(text);
      if (matches.length === 0) return;
      context.report({
        node,
        messageId: "hardcodedDomainTerm",
        data: { term: matches[0] },
      });
    }

    return {
      JSXText(node) {
        inspect(node, node.value);
      },
      Literal(node) {
        if (typeof node.value !== "string") return;
        inspect(node, node.value);
      },
      TemplateElement(node) {
        inspect(node, node.value.cooked ?? node.value.raw);
      },
    };
  },
};

export const plugin = {
  rules: { "no-legacy-terms": rule, "no-hardcoded-domain-terms": domainTermsRule },
};

export default plugin;
