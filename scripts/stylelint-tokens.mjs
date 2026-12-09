/**
 * Local Stylelint plugin for design tokens:
 *   - `qrew/no-ad-hoc-tokens`: custom properties are defined only in `src/styles/tokens.css` and
 *     `src/theme/` (switched off there by the config), except `--local-*` in a CSS Module.
 *   - `qrew/known-tokens`: `var(--name)` names a token those files declare.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";

const { createPlugin, utils } = stylelint;

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP_TOKENS = "src/styles/tokens.css";
const THEME_ENTRY = "src/theme/styles/styles.css";
const THEME_TYPES = "src/theme/types.ts";

/** Set from JSX (`--local-*`) or by a framework, so they need no declaration. */
const UNDECLARED_OK = /^--(?:local|font-geist|tw)-/;

function read(file) {
  return fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Custom properties declared in a stylesheet and in the local stylesheets it imports. */
function declaredIn(file, seen = new Set()) {
  if (seen.has(file)) return [];
  seen.add(file);
  const css = read(file);
  const names = [...css.matchAll(/(?<=^|[;{])\s*(--[\w-]+)\s*:/g)].map((match) => match[1]);
  for (const [, target] of css.matchAll(/@import\s+(?:url\()?\s*["'](\.[^"']+)["']/g)) {
    names.push(...declaredIn(path.resolve(path.dirname(file), target), seen));
  }
  return names;
}

/** The keys of the theme engine's `SemanticTokens`, which it sets at runtime. */
function engineTokens(file) {
  const body = /interface SemanticTokens\b[^{]*\{([^}]*)\}/.exec(read(file))?.[1] ?? "";
  const names = [...body.matchAll(/["'](--[\w-]+)["']\s*\??\s*:/g)].map((match) => match[1]);
  if (names.length === 0) {
    throw new Error(`No tokens found in \`interface SemanticTokens\` in ${file}; update scripts/stylelint-tokens.mjs.`);
  }
  return names;
}

export function collectKnownTokens(rootDir = REPO_ROOT) {
  return new Set([
    ...declaredIn(path.join(rootDir, APP_TOKENS)),
    ...declaredIn(path.join(rootDir, THEME_ENTRY)),
    ...engineTokens(path.join(rootDir, THEME_TYPES)),
  ]);
}

function rule(ruleName, messages, check) {
  const ruleFunction = (primary) => (root, result) => {
    if (!primary) return;
    check(root, (node, message) => utils.report({ ruleName, result, node, message }));
  };
  Object.assign(ruleFunction, { ruleName, messages: utils.ruleMessages(ruleName, messages) });
  return ruleFunction;
}

const AD_HOC = "qrew/no-ad-hoc-tokens";
const adHocMessages = {
  rejected: (name) =>
    `Unexpected custom property "${name}". Use a token, add it to ${APP_TOKENS}, or name it --local-* in a CSS Module.`,
};
const noAdHocTokens = rule(AD_HOC, adHocMessages, (root, report) => {
  const isModule = Boolean(root.source?.input.file?.endsWith(".module.css"));
  const check = (node, name) => {
    if (!name.startsWith("--") || (isModule && name.startsWith("--local-"))) return;
    report(node, noAdHocTokens.messages.rejected(name));
  };
  root.walkDecls((decl) => check(decl, decl.prop));
  root.walkAtRules("property", (atRule) => check(atRule, atRule.params.trim()));
});

const KNOWN = "qrew/known-tokens";
const knownMessages = {
  rejected: (name) =>
    `Unknown token "${name}". Use a token from ${APP_TOKENS} or src/theme (dynamic values are named --local-*).`,
};
let knownTokensCache;
const knownTokens = rule(KNOWN, knownMessages, (root, report) => {
  const known = (knownTokensCache ??= collectKnownTokens());
  const check = (node, value) => {
    for (const [, name] of value.matchAll(/var\(\s*(--[^\s,()]+)/gi)) {
      if (!known.has(name) && !UNDECLARED_OK.test(name)) {
        report(node, knownTokens.messages.rejected(name));
      }
    }
  };
  root.walkDecls((decl) => check(decl, decl.value));
  root.walkAtRules((atRule) => check(atRule, atRule.params));
});

const plugins = [createPlugin(AD_HOC, noAdHocTokens), createPlugin(KNOWN, knownTokens)];

export default plugins;
