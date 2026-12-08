/**
 * ESLint rule `qrew/import-boundaries`: which folders under `src/` may import which.
 *
 * It resolves `@/` and relative specifiers to a repository path, so both spellings are covered,
 * as are re-exports, `import()` and `import("…")` types. It has its own rule id so its baseline in
 * `eslint-suppressions.json` is never mixed with another rule's count.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Repo-relative POSIX path an import points to, or `null` for a package. */
function resolveImport(specifier, filename) {
  if (specifier.startsWith("@/")) return path.posix.normalize(`src/${specifier.slice(2)}`);
  if (!specifier.startsWith(".")) return null;
  const target = path.resolve(path.dirname(filename), specifier);
  return path.relative(ROOT, target).split(path.sep).join("/");
}

function isUnder(file, dir) {
  return file === dir || file.startsWith(`${dir}/`);
}

function storeDomainOf(file) {
  const match = file.match(/^src\/lib\/store\/([^/.]+)(?:\/|\.ts$|$)/);
  if (!match || match[1] === "context" || match[1] === "index") return null;
  return match[1];
}

function seedDomainOf(file) {
  const match = file.match(/^src\/lib\/seed\/([^/.]+)(?:\/|\.ts$|$)/);
  if (!match || match[1] === "ui-showcase" || match[1] === "index") return null;
  return match[1] === "invoice-templates" ? "office-config" : match[1];
}

function typesDomainOf(file) {
  const match = file.match(/^src\/lib\/types\/([^/.]+)(?:\/|\.ts$|$)/);
  if (!match || match[1] === "shared" || match[1] === "index") return null;
  return match[1];
}

function dataDomainOf(file) {
  return storeDomainOf(file) ?? seedDomainOf(file) ?? typesDomainOf(file);
}

function featureOf(file) {
  const match = file.match(/^src\/features\/([^/]+)(\/.*)?$/);
  return match ? { name: match[1], rest: (match[2] ?? "").replace(/\/$/, "") } : null;
}

/** The message id of the boundary that `file` importing `target` breaks, or `null`. */
function brokenBoundary(file, target) {
  if (isUnder(file, "src/lib")) {
    if (isUnder(target, "src/features") || isUnder(target, "src/components")) return "libUpward";
    const fromDomain = dataDomainOf(file);
    const toDomain = dataDomainOf(target);
    if (fromDomain && toDomain && fromDomain !== toDomain) return "crossStoreDomain";
  }
  if (isUnder(file, "src/components/ui") && isUnder(target, "src/features")) return "uiToFeature";

  const from = featureOf(file);
  if (!from) return null;
  if (isUnder(target, "src/mocks")) return "featureToMocks";
  const to = featureOf(target);
  const isPublic = to && /^(\/index(\.[jt]sx?)?)?$/.test(to.rest);
  return to && to.name !== from.name && !isPublic ? "crossFeature" : null;
}

const rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      crossFeature:
        "A feature must not import another feature's internals ('{{source}}'). Import its public `index.ts`, or move the shared code to `src/lib` or `src/components`.",
      crossStoreDomain:
        "A data domain module must not import another domain module ('{{source}}'). Route cross-domain cascades through `StoreContext` or the `DataStore` facade.",
      libUpward:
        "`src/lib` must not import from `src/features` or `src/components` ('{{source}}'). Move the shared code down into `src/lib`.",
      uiToFeature:
        "`src/components/ui` primitives must not import from `src/features` ('{{source}}').",
      featureToMocks:
        "Features must not import from `src/mocks` ('{{source}}'); read and write through the `@/api` hooks.",
    },
  },
  create(context) {
    const file = path.relative(ROOT, context.filename).split(path.sep).join("/");

    function check(node) {
      const source =
        node?.type === "TemplateLiteral" && node.expressions.length === 0
          ? node.quasis[0].value.cooked
          : node?.value;
      if (typeof source !== "string") return;
      const target = resolveImport(source, context.filename);
      const messageId = target && brokenBoundary(file, target);
      if (messageId) context.report({ node, messageId, data: { source } });
    }

    return {
      ImportDeclaration: (node) => check(node.source),
      ExportNamedDeclaration: (node) => check(node.source),
      ExportAllDeclaration: (node) => check(node.source),
      ImportExpression: (node) => check(node.source),
      TSImportType: (node) => check(node.source ?? node.argument?.literal ?? node.argument),
    };
  },
};

const plugin = { rules: { "import-boundaries": rule } };

export default plugin;
