/**
 * ESLint rule `qrew-terms/no-legacy-terms`: fails when new hard-coded `"shop"` or `"store"`
 * UI copy appears in `src/features/` or `src/components/`. Product/commerce phrases on the
 * allowlist (such as `"storefront"` or `"store pickup"`) and technical keys/paths are exempt.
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

export const plugin = { rules: { "no-legacy-terms": rule } };

export default plugin;
