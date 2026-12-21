#!/usr/bin/env node
/**
 * API contract checks, run by `pnpm check:contracts`:
 *   - every file in `src/contracts/qrew1/` matches its SHA-256 in `src/contracts/qrew1/manifest.json`;
 *   - every file in `src/contracts/proposed/` names its upstream qrew1 issue in an `@upstream`
 *     header (`pending` while no issue exists yet);
 *   - every mock handler file that serves `/api/v1` has a contract test;
 *   - the removed OpenAPI spec, its registry and its generator have not come back.
 * Run with `--update-qrew1` after an intentional verbatim re-sync from `qrew1`.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QREW1_DIR = "src/contracts/qrew1";
const QREW1_MANIFEST = `${QREW1_DIR}/manifest.json`;
const PROPOSED_DIR = "src/contracts/proposed";
const HANDLERS_DIR = "src/mocks/handlers";
const TESTS_DIR = "src/mocks/__tests__";
/** Removed on purpose: Qrew generates its spec from its real routes at `/api/openapi.json`. */
export const REMOVED_PATHS = [
  "public/spec",
  "scripts/generate-openapi.mjs",
  "scripts/generate-openapi.test.mjs",
  "src/contracts/registry",
];
/** Handler files that serve no endpoint of their own. */
export const EXEMPT_HANDLERS = ["controls", "index", "not-found"];

const UPSTREAM = /@upstream[ \t]+(?:shahriarkhansakib\/Qrew#[1-9]\d*|pending)[ \t]*(?:\*\/)?[ \t]*$/m;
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

function hashFile(rootDir, rel) {
  return crypto.createHash("sha256").update(read(rootDir, rel), "utf8").digest("hex");
}

export function buildQrew1Manifest({ rootDir = DEFAULT_ROOT } = {}) {
  const files = sourceFiles(rootDir, QREW1_DIR);
  return {
    source: QREW1_DIR,
    generatedBy: "node scripts/check-contracts.mjs --update-qrew1",
    files: Object.fromEntries(files.map((file) => [file, hashFile(rootDir, `${QREW1_DIR}/${file}`)])),
  };
}

export function writeQrew1Manifest({ rootDir = DEFAULT_ROOT } = {}) {
  const manifest = buildQrew1Manifest({ rootDir });
  const full = path.join(rootDir, QREW1_MANIFEST);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return manifest;
}

function checkQrew1Manifest(rootDir) {
  const qrew1Files = sourceFiles(rootDir, QREW1_DIR);
  const manifestFull = path.join(rootDir, QREW1_MANIFEST);
  const manifestExists = fs.existsSync(manifestFull);
  if (qrew1Files.length === 0 && !manifestExists) return [];

  if (!manifestExists) {
    return [
      `${QREW1_MANIFEST} is missing. Verbatim qrew1 contracts require a SHA-256 manifest; see src/contracts/AGENTS.md (or run \`pnpm check:contracts -- --update-qrew1\` after an intentional re-sync).`,
    ];
  }

  let parsed;
  try {
    parsed = JSON.parse(read(rootDir, QREW1_MANIFEST));
  } catch (error) {
    return [
      `${QREW1_MANIFEST} is not valid JSON (${error.message}). See src/contracts/AGENTS.md (or run \`pnpm check:contracts -- --update-qrew1\` after an intentional re-sync).`,
    ];
  }

  if (!parsed || typeof parsed !== "object" || !parsed.files || typeof parsed.files !== "object" || Array.isArray(parsed.files)) {
    return [
      `${QREW1_MANIFEST} must contain a \`files\` object mapping filenames to SHA-256 hashes. See src/contracts/AGENTS.md.`,
    ];
  }

  const problems = [];
  const recorded = parsed.files;

  for (const file of qrew1Files) {
    const rel = `${QREW1_DIR}/${file}`;
    if (!(file in recorded)) {
      problems.push(
        `${rel} is not recorded in ${QREW1_MANIFEST}. Never edit src/contracts/qrew1/ by hand; see src/contracts/AGENTS.md (or run \`pnpm check:contracts -- --update-qrew1\` after an intentional re-sync).`,
      );
      continue;
    }
    if (hashFile(rootDir, rel) !== recorded[file]) {
      problems.push(
        `${rel} SHA-256 does not match ${QREW1_MANIFEST}. Never edit src/contracts/qrew1/ by hand; put UI additions in src/contracts/proposed/ (see src/contracts/AGENTS.md), or run \`pnpm check:contracts -- --update-qrew1\` after an intentional re-sync.`,
      );
    }
  }

  for (const file of Object.keys(recorded).sort()) {
    if (!qrew1Files.includes(file)) {
      problems.push(
        `${QREW1_DIR}/${file} is listed in ${QREW1_MANIFEST} but no longer exists. See src/contracts/AGENTS.md (or run \`pnpm check:contracts -- --update-qrew1\` after an intentional re-sync).`,
      );
    }
  }

  return problems;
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
  const problems = [...checkQrew1Manifest(rootDir)];

  for (const rel of REMOVED_PATHS) {
    if (fs.existsSync(path.join(rootDir, rel))) {
      problems.push(
        `${rel} was removed on purpose; delete it (in a merge conflict, accept the deletion). ` +
          "Qrew's `/api/openapi.json` is the only API spec.",
      );
    }
  }

  for (const file of sourceFiles(rootDir, PROPOSED_DIR)) {
    const rel = `${PROPOSED_DIR}/${file}`;
    if (!hasUpstreamHeader(read(rootDir, rel))) {
      problems.push(
        `${rel} has no \`@upstream\` header. Start the file with \`// @upstream shahriarkhansakib/Qrew#N\`, ` +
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
  if (process.argv.includes("--update-qrew1")) {
    const manifest = writeQrew1Manifest();
    console.log(
      `✓ updated ${QREW1_MANIFEST} (${Object.keys(manifest.files).length} files)`,
    );
    process.exit(0);
  }
  const problems = checkContracts();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    console.error("\nSee src/contracts/AGENTS.md.");
    process.exit(1);
  }
  console.log(
    "✓ qrew1 manifest matches, proposed contracts name their upstream issue, every handler has a contract test, and there is no local API spec",
  );
}
