#!/usr/bin/env node
/**
 * Checks that every static CSS Module key accessed via `styles.x` or `styles["x"]` in `src/`
 * actually exists in the imported `.module.css` file.
 * Dynamic accesses such as ``styles[`x-${y}`]`` or `styles[key]` cannot be checked statically
 * and are skipped.
 *
 * Usage:
 *   node scripts/check-css-module-keys.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = "src";
const SOURCE_EXT_RE = /\.(?:[cm]?[jt]sx?)$/;
const MODULE_IMPORT_RE =
  /^\s*import\s+(?:\*\s+as\s+)?([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+\.module\.css)["']\s*;?/gm;

/** Removes CSS comments, strings, and `url(...)` arguments so dots inside them aren't read as classes. */
function sanitizeCss(css) {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const ch = css[i];
    const next = css[i + 1];

    if (ch === "/" && next === "*") {
      const end = css.indexOf("*/", i + 2);
      i = end === -1 ? css.length : end + 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < css.length) {
        if (css[i] === "\\") {
          i += 2;
          continue;
        }
        if (css[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      out += " ";
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
}

/** Strips `:global(...)` calls while balancing nested parentheses. */
function stripGlobalPseudo(selector) {
  let out = "";
  let i = 0;
  while (i < selector.length) {
    if (selector.startsWith(":global(", i)) {
      let depth = 1;
      i += ":global(".length;
      while (i < selector.length && depth > 0) {
        if (selector[i] === "(") depth += 1;
        else if (selector[i] === ")") depth -= 1;
        i += 1;
      }
      out += " ";
      continue;
    }
    out += selector[i];
    i += 1;
  }
  return out;
}

function collectSelectorsFromBlock(css, keys) {
  let i = 0;
  let buf = "";

  while (i < css.length) {
    const ch = css[i];
    if (ch === ";") {
      buf = "";
      i += 1;
      continue;
    }

    if (ch === "{") {
      const header = buf.trim();
      buf = "";
      let depth = 1;
      const bodyStart = i + 1;
      i += 1;
      while (i < css.length && depth > 0) {
        if (css[i] === "{") depth += 1;
        else if (css[i] === "}") depth -= 1;
        i += 1;
      }
      const body = css.slice(bodyStart, depth === 0 ? i - 1 : i);

      if (/^:global$/.test(header)) {
        continue;
      }

      if (header.startsWith("@")) {
        if (/^@(?:media|supports|layer|container|scope|document)\b/i.test(header)) {
          collectSelectorsFromBlock(body, keys);
        }
        continue;
      }

      const cleanedHeader = stripGlobalPseudo(header);
      for (const match of cleanedHeader.matchAll(/\.([A-Za-z_-][A-Za-z0-9_-]*)/g)) {
        keys.add(match[1]);
      }

      // Support CSS nesting inside rule blocks.
      collectSelectorsFromBlock(body, keys);
      continue;
    }

    buf += ch;
    i += 1;
  }
}

/**
 * Extracts local CSS class names defined in a CSS Module file.
 * Selectors inside `:global(...)` or `:global { ... }` are excluded.
 */
export function extractCssModuleKeys(css) {
  const keys = new Set();
  collectSelectorsFromBlock(sanitizeCss(css), keys);
  return keys;
}

/** Strips JS/TS `//` and `/* ... * /` comments while keeping string literals intact. */
function stripJsComments(source) {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < source.length) {
        if (source[i] === "\\") {
          out += source.slice(i, i + 2);
          i += 2;
          continue;
        }
        out += source[i];
        if (source[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "/") {
      const nl = source.indexOf("\n", i + 2);
      i = nl === -1 ? source.length : nl;
      continue;
    }

    if (ch === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Finds all CSS Module key accesses (`ident.key` or `ident["key"]`) in JS/TS source. */
export function findAccessedModuleKeys(source, ident) {
  const code = stripJsComments(source);
  const safeIdent = escapeRegExp(ident);
  const dotRe = new RegExp(`\\b${safeIdent}\\s*\\.\\s*([A-Za-z_$][A-Za-z0-9_$]*)`, "g");
  const bracketRe = new RegExp(
    `\\b${safeIdent}\\s*\\[\\s*(?:"([^"\\n]+)"|'([^'\\n]+)')\\s*\\]`,
    "g",
  );
  const used = new Set();

  for (const match of code.matchAll(dotRe)) {
    used.add(match[1]);
  }
  for (const match of code.matchAll(bracketRe)) {
    used.add(match[1] ?? match[2]);
  }

  return [...used].sort();
}

function resolveModulePath(rootDir, importingRelFile, specifier) {
  if (specifier.startsWith("@/")) {
    return path.join(rootDir, SRC_DIR, specifier.slice(2));
  }
  const importingAbs = path.join(rootDir, importingRelFile);
  return path.resolve(path.dirname(importingAbs), specifier);
}

function listSourceFiles(rootDir) {
  const dir = path.join(rootDir, SRC_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true })
    .map((file) => String(file).split(path.sep).join("/"))
    .filter((file) => SOURCE_EXT_RE.test(file) && !file.endsWith(".d.ts"))
    .sort()
    .map((file) => `${SRC_DIR}/${file}`);
}

export function checkCssModuleKeys({ rootDir = DEFAULT_ROOT } = {}) {
  const problems = [];

  for (const relFile of listSourceFiles(rootDir)) {
    const fullPath = path.join(rootDir, relFile);
    const source = fs.readFileSync(fullPath, "utf8");
    const imports = [...source.matchAll(MODULE_IMPORT_RE)];
    if (imports.length === 0) continue;

    for (const match of imports) {
      const ident = match[1];
      const specifier = match[2];
      const moduleAbs = resolveModulePath(rootDir, relFile, specifier);
      const moduleRel = path.relative(rootDir, moduleAbs).split(path.sep).join("/");

      if (!fs.existsSync(moduleAbs)) {
        problems.push(`${relFile}: imported CSS Module "${specifier}" does not exist (${moduleRel}).`);
        continue;
      }

      const definedKeys = extractCssModuleKeys(fs.readFileSync(moduleAbs, "utf8"));
      const usedKeys = findAccessedModuleKeys(source, ident);

      for (const key of usedKeys) {
        if (!definedKeys.has(key)) {
          problems.push(
            `${relFile}: \`${ident}.${key}\` is not defined in ${moduleRel}.`,
          );
        }
      }
    }
  }

  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkCssModuleKeys();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    process.exit(1);
  }
  console.log("✓ Every CSS Module class key reference exists in its .module.css file");
}
