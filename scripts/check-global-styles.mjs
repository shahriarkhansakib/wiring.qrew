#!/usr/bin/env node
/**
 * Locks the global CSS pile and blocks new plain CSS under features/components:
 *   - no new file in `src/styles/` and no new `@import` in `src/app/globals.css`;
 *   - no new non-module `*.css` file under `src/features/` or `src/components/`.
 * Screen-specific rules go in a CSS Module (`*.module.css`) next to the component.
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
const SCOPED_STYLE_DIRS = ["src/features", "src/components"];

export const ALLOWED_STYLE_FILES = [
  "chatbot.css",
  "components.css",
  "design-overview.css",
  "office-config.css",
  "plans.css",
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
  "../styles/office-config.css",
  "../components/theme/theme-studio.css",
  "../styles/ui-components.css",
  "../styles/chatbot.css",
  "../styles/plans.css",
  "tailwindcss/utilities.css",
  "../features/qrewflow/qrewflow.css",
];

export const ALLOWED_PLAIN_CSS_FILES = [
  "src/components/theme/theme-studio.css",
  "src/features/office-config/office-roles.css",
  "src/features/qrewflow/qrewflow.css",
  "src/features/ui-components/table/table-folders.css",
  "src/features/ui-components/table/table-modals.css",
  "src/features/ui-components/table/table-nested.css",
  "src/features/ui-components/table/table-tree.css",
  "src/features/ui-components/table/table-views.css",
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

function plainScopedCssFiles(rootDir) {
  return SCOPED_STYLE_DIRS.flatMap((dir) =>
    walk(path.join(rootDir, dir), `${dir}/`).filter(
      (file) => file.endsWith(".css") && !file.endsWith(".module.css"),
    ),
  ).sort();
}

export function checkGlobalStyles({
  rootDir = DEFAULT_ROOT,
  allowedFiles = ALLOWED_STYLE_FILES,
  allowedImports = ALLOWED_GLOBAL_IMPORTS,
  allowedPlainCssFiles = ALLOWED_PLAIN_CSS_FILES,
} = {}) {
  const files = walk(path.join(rootDir, STYLES_DIR)).filter(
    (file) => file !== "AGENTS.md" && file !== "CLAUDE.md",
  );
  const imports = globalImports(rootDir);
  const plainCssFiles = plainScopedCssFiles(rootDir);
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
    ...plainCssFiles
      .filter((file) => !allowedPlainCssFiles.includes(file))
      .map(
        (file) =>
          `${file}: no new plain CSS files under src/features/ or src/components/. ${fix}`,
      ),
    ...allowedFiles
      .filter((file) => !files.includes(file))
      .map((file) => `${STYLES_DIR}/${file} no longer exists. ${prune}`),
    ...allowedImports
      .filter((specifier) => !imports.includes(specifier))
      .map((specifier) => `${GLOBALS_FILE} no longer imports "${specifier}". ${prune}`),
    ...allowedPlainCssFiles
      .filter((file) => !plainCssFiles.includes(file))
      .map((file) => `${file} no longer exists. ${prune}`),
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkGlobalStyles();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    process.exit(1);
  }
}
