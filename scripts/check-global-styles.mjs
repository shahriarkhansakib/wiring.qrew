#!/usr/bin/env node
/**
 * Locks the global CSS pile: no new file in `src/styles/` and no new `@import` in
 * `src/app/globals.css`. Screen-specific rules go in a CSS Module next to the component.
 * Run by `pnpm lint:css`.
 *
 * The allowlists only shrink: an entry that no longer exists fails too, so a removed stylesheet
 * cannot come back unnoticed.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STYLES_DIR = "src/styles";
const GLOBALS_FILE = "src/app/globals.css";

export const ALLOWED_STYLE_FILES = [
  "account.css",
  "chatbot.css",
  "components.css",
  "department.css",
  "design-overview.css",
  "landing.css",
  "member.css",
  "office-config.css",
  "office.css",
  "plans.css",
  "roles-permissions.css",
  "tokens.css",
  "ui-components.css",
  "ui-primitives.css",
];

export const ALLOWED_GLOBAL_IMPORTS = [
  "tailwindcss/theme.css",
  "../theme/styles/styles.css",
  "../styles/tokens.css",
  "../styles/components.css",
  "../styles/ui-primitives.css",
  "../styles/design-overview.css",
  "../styles/landing.css",
  "../styles/department.css",
  "../styles/member.css",
  "../styles/office.css",
  "../styles/office-config.css",
  "../components/theme/theme-studio.css",
  "../styles/ui-components.css",
  "../styles/chatbot.css",
  "../styles/account.css",
  "../styles/roles-permissions.css",
  "../styles/plans.css",
  "tailwindcss/utilities.css",
  "../features/qrewflow/qrewflow.css",
];

function walk(dir, prefix = "") {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = `${prefix}${entry.name}`;
    return entry.isDirectory() ? walk(path.join(dir, entry.name), `${rel}/`) : [rel];
  });
}

function globalImports(rootDir) {
  const full = path.join(rootDir, GLOBALS_FILE);
  if (!fs.existsSync(full)) return [];
  const css = fs.readFileSync(full, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/@import\s*(?:url\(\s*)?["']?([^"')\s;]+)/g)].map((match) => match[1]);
}

export function checkGlobalStyles({
  rootDir = DEFAULT_ROOT,
  allowedFiles = ALLOWED_STYLE_FILES,
  allowedImports = ALLOWED_GLOBAL_IMPORTS,
} = {}) {
  const files = walk(path.join(rootDir, STYLES_DIR)).filter(
    (file) => file !== "AGENTS.md" && file !== "CLAUDE.md",
  );
  const imports = globalImports(rootDir);
  const fix =
    "Use `@/components/ui` primitives and tokens, or a CSS Module (`Foo.module.css`) next to the component.";
  const prune = "Remove it from the allowlist in scripts/check-global-styles.mjs.";

  return [
    ...files
      .filter((file) => !allowedFiles.includes(file))
      .map((file) => `${STYLES_DIR}/${file}: no new global stylesheets. ${fix}`),
    ...imports
      .filter((specifier) => !allowedImports.includes(specifier))
      .map((specifier) => `${GLOBALS_FILE}: no new \`@import "${specifier}"\`. ${fix}`),
    ...allowedFiles
      .filter((file) => !files.includes(file))
      .map((file) => `${STYLES_DIR}/${file} no longer exists. ${prune}`),
    ...allowedImports
      .filter((specifier) => !imports.includes(specifier))
      .map((specifier) => `${GLOBALS_FILE} no longer imports "${specifier}". ${prune}`),
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkGlobalStyles();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    process.exit(1);
  }
}
