#!/usr/bin/env node
/**
 * Soft file size budget for `src/`, with recorded exceptions.
 *
 * A file over the budget needs an entry in `file-size-exceptions.json`:
 *   "src/path/File.tsx": { "ceiling": 650, "reason": "why it is not split", "issue": 34 }
 *
 * The check fails when a file is over the budget with no entry, has grown past its ceiling, or has
 * an entry it no longer needs, and when the exceptions file is malformed or unsorted.
 *
 * Usage:
 *   node scripts/file-size-budget.mjs           check
 *   node scripts/file-size-budget.mjs --write   reset ceilings, prune stale entries and add
 *                                               missing ones (a person fills in `reason`, `issue`)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const EXCEPTIONS_FILE = "file-size-exceptions.json";
export const BUDGETS = { ".ts": 400, ".tsx": 400, ".css": 600 };
export const CEILING_STEP = 50;
/** Tests, the portable theme engine and the files copied from Qrew. */
const EXEMPT = [/(^|\/)__tests__\//, /^src\/theme\//, /^src\/contracts\/qrew1\//, /^src\/lib\/formula\//];

export function countLines(text) {
  if (text === "") return 0;
  const lines = text.split(/\r\n|\r|\n/);
  return lines.at(-1) === "" ? lines.length - 1 : lines.length;
}

export function ceilingFor(lines) {
  return Math.ceil(lines / CEILING_STEP) * CEILING_STEP;
}

/** Budget in lines for a repo-relative POSIX path, or `null` when the file has none. */
export function budgetFor(file) {
  if (!file.startsWith("src/") || EXEMPT.some((pattern) => pattern.test(file))) return null;
  return BUDGETS[path.posix.extname(file)] ?? null;
}

function walk(rootDir, relDir) {
  const full = path.join(rootDir, relDir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    const rel = `${relDir}/${entry.name}`;
    return entry.isDirectory() ? walk(rootDir, rel) : [rel];
  });
}

/** `{ file: lines }` for every file over its budget. */
function findOversized(rootDir) {
  const oversized = {};
  for (const file of walk(rootDir, "src").sort()) {
    const budget = budgetFor(file);
    if (budget === null) continue;
    const lines = countLines(fs.readFileSync(path.join(rootDir, file), "utf8"));
    if (lines > budget) oversized[file] = lines;
  }
  return oversized;
}

function readExceptions(rootDir) {
  const full = path.join(rootDir, EXCEPTIONS_FILE);
  if (!fs.existsSync(full)) return { entries: {} };
  let entries;
  try {
    entries = JSON.parse(fs.readFileSync(full, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    return { error: `${EXCEPTIONS_FILE} is not valid JSON (${error.message}); fix it by hand.` };
  }
  if (!isObject(entries)) {
    return { error: `${EXCEPTIONS_FILE} must be one object of "path": { ceiling, reason, issue }.` };
  }
  return { entries };
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function entryProblems(file, entry) {
  if (!isObject(entry)) return [`${file}: the entry must be { ceiling, reason, issue }.`];
  const problems = [];
  if (!isPositiveInteger(entry.ceiling)) {
    problems.push(`${file}: \`ceiling\` must be a positive whole number of lines.`);
  }
  if (typeof entry.reason !== "string" || entry.reason.trim() === "") {
    problems.push(`${file}: write a \`reason\` saying why this file is not split.`);
  }
  if (!isPositiveInteger(entry.issue)) {
    problems.push(`${file}: set \`issue\` to the number of the issue that tracks or justifies it.`);
  }
  return problems;
}

/** Returns the list of failures; an empty list means the budget holds. */
export function checkFileSizes({ rootDir = DEFAULT_ROOT } = {}) {
  const { entries, error } = readExceptions(rootDir);
  if (error) return [error];

  const problems = [];
  const keys = Object.keys(entries);
  if (keys.join("\n") !== [...keys].sort().join("\n")) {
    problems.push(
      `${EXCEPTIONS_FILE}: keys must be in alphabetical order (run \`pnpm check:size --write\`).`,
    );
  }

  const oversized = findOversized(rootDir);
  for (const [file, lines] of Object.entries(oversized)) {
    if (!Object.hasOwn(entries, file)) {
      problems.push(
        `${file}: ${lines} lines, over the budget of ${budgetFor(file)}. Split it, or add an entry ` +
          `to ${EXCEPTIONS_FILE} (ceiling ${ceilingFor(lines)}, a reason and an issue number).`,
      );
    }
  }

  for (const [file, entry] of Object.entries(entries)) {
    if (!Object.hasOwn(oversized, file)) {
      problems.push(
        `${file}: the entry in ${EXCEPTIONS_FILE} is no longer needed (the file is within the ` +
          "budget, exempt or gone). Remove it (`pnpm check:size --write`).",
      );
      continue;
    }
    problems.push(...entryProblems(file, entry));
    const lines = oversized[file];
    if (isPositiveInteger(entry?.ceiling) && lines > entry.ceiling) {
      problems.push(
        `${file}: ${lines} lines, past its ceiling of ${entry.ceiling}. Split it, or run ` +
          "`pnpm check:size --write` and say why it grew in the PR.",
      );
    }
  }
  return problems;
}

/** Rewrites the exceptions file from the files over budget, keeping every `reason` and `issue`. */
export function writeExceptions({ rootDir = DEFAULT_ROOT } = {}) {
  const { entries, error } = readExceptions(rootDir);
  if (error) return [error];

  const next = {};
  for (const [file, lines] of Object.entries(findOversized(rootDir))) {
    const previous = isObject(entries[file]) ? entries[file] : { reason: "", issue: null };
    next[file] = { ...previous, ceiling: ceilingFor(lines) };
  }
  fs.writeFileSync(path.join(rootDir, EXCEPTIONS_FILE), `${JSON.stringify(next, null, 2)}\n`);
  return checkFileSizes({ rootDir });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const write = process.argv.includes("--write");
  const problems = write ? writeExceptions() : checkFileSizes();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    process.exit(1);
  }
  console.log(write ? `✓ ${EXCEPTIONS_FILE} written` : "✓ file size budget holds");
}
