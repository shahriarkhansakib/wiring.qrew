#!/usr/bin/env node
/**
 * API contract checks, run by `pnpm check:contracts`:
 *   - every file in `src/contracts/proposed/` names its upstream qrew1 issue in an `@upstream`
 *     header (`pending` while no issue exists yet);
 *   - every mock handler file that serves `/api/v1` has a contract test.
 * Nothing compares `src/contracts/qrew1/` with qrew1: contracts are designed here first.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROPOSED_DIR = "src/contracts/proposed";
const HANDLERS_DIR = "src/mocks/handlers";
const TESTS_DIR = "src/mocks/__tests__";
/** Handler files that serve no endpoint of their own. */
export const EXEMPT_HANDLERS = ["controls", "index", "not-found"];

const UPSTREAM = /@upstream[ \t]+(?:shahriarkhansakib\/qrew1#[1-9]\d*|pending)[ \t]*(?:\*\/)?[ \t]*$/m;
const LEADING_COMMENTS = /^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/;

/** TypeScript files under `rel`, as paths relative to it. Tests are skipped. */
function sourceFiles(rootDir, rel) {
  const dir = path.join(rootDir, rel);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { recursive: true })
    .map((file) => String(file).split(path.sep).join("/"))
    .filter((file) => /\.tsx?$/.test(file) && !/(^|\/)__tests__\/|\.test\.tsx?$/.test(file))
    .sort();
}

function read(rootDir, rel) {
  return fs.readFileSync(path.join(rootDir, rel), "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
}

export function hasUpstreamHeader(text) {
  return UPSTREAM.test(LEADING_COMMENTS.exec(text)[0]);
}

/** True when the code, comment lines aside, declares an MSW route or names `/api/v1`. */
export function servesApi(text) {
  const code = text.replace(/^[ \t]*(?:\/\/|\/\*|\*(?!\/)).*$/gm, "");
  return /\bhttp\s*\.\s*(?:all|get|head|options|post|put|patch|delete)\s*\(|\/api\/v1\b/.test(code);
}

export function checkContracts({ rootDir = DEFAULT_ROOT } = {}) {
  const problems = [];

  for (const file of sourceFiles(rootDir, PROPOSED_DIR)) {
    const rel = `${PROPOSED_DIR}/${file}`;
    if (!hasUpstreamHeader(read(rootDir, rel))) {
      problems.push(
        `${rel} has no \`@upstream\` header. Start the file with \`// @upstream shahriarkhansakib/qrew1#N\`, ` +
          "or `// @upstream pending` while no qrew1 issue exists yet.",
      );
    }
  }

  for (const file of sourceFiles(rootDir, HANDLERS_DIR)) {
    const name = file.replace(/\.tsx?$/, "");
    if (EXEMPT_HANDLERS.includes(name)) continue;
    const rel = `${HANDLERS_DIR}/${file}`;
    const test = `${TESTS_DIR}/${name}.contract.test.ts`;
    if (servesApi(read(rootDir, rel)) && !fs.existsSync(path.join(rootDir, test))) {
      problems.push(`${rel} serves \`/api/v1\` without a contract test. Add ${test}.`);
    }
  }

  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkContracts();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    console.error("\nSee src/contracts/AGENTS.md.");
    process.exit(1);
  }
  console.log("✓ proposed contracts name their upstream issue and every handler has a contract test");
}
