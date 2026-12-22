#!/usr/bin/env node
/**
 * API contract checks, run by `pnpm check:contracts`:
 *   - every file in `src/contracts/qrew1/` matches its SHA-256 in `src/contracts/qrew1/manifest.json`;
 *   - every file in `src/lib/formula/` (Qrew's formula engine) matches its own `manifest.json`;
 *   - every file in `src/contracts/proposed/` names its upstream qrew1 issue in an `@upstream`
 *     header (`pending` while no issue exists yet);
 *   - every mock handler file that serves `/api/v1` has a contract test;
 *   - the removed OpenAPI spec, its registry and its generator have not come back.
 * Run with `--update-qrew1` or `--update-formula` after an intentional verbatim re-sync from `qrew1`.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const QREW1_DIR = "src/contracts/qrew1";
const FORMULA_DIR = "src/lib/formula";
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

/** Folders copied verbatim from Qrew, each locked by a SHA-256 manifest of its own. */
const COPIES = {
  qrew1: {
    dir: QREW1_DIR,
    update: "--update-qrew1",
    kind: "qrew1 contracts",
    never: "Never edit src/contracts/qrew1/ by hand; put UI additions in src/contracts/proposed/",
  },
  formula: {
    dir: FORMULA_DIR,
    update: "--update-formula",
    kind: "formula engine files",
    never: "Never edit src/lib/formula/ by hand; change it in Qrew and re-sync",
  },
};

const manifestPath = (copy) => `${copy.dir}/manifest.json`;

function buildManifest(copy, rootDir) {
  const files = sourceFiles(rootDir, copy.dir);
  return {
    source: copy.dir,
    generatedBy: `node scripts/check-contracts.mjs ${copy.update}`,
    files: Object.fromEntries(files.map((file) => [file, hashFile(rootDir, `${copy.dir}/${file}`)])),
  };
}

function writeManifest(copy, rootDir) {
  const manifest = buildManifest(copy, rootDir);
  const full = path.join(rootDir, manifestPath(copy));
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return manifest;
}

export const buildQrew1Manifest = ({ rootDir = DEFAULT_ROOT } = {}) => buildManifest(COPIES.qrew1, rootDir);
export const writeQrew1Manifest = ({ rootDir = DEFAULT_ROOT } = {}) => writeManifest(COPIES.qrew1, rootDir);
export const writeFormulaManifest = ({ rootDir = DEFAULT_ROOT } = {}) => writeManifest(COPIES.formula, rootDir);

function checkManifest(copy, rootDir) {
  const manifestRel = manifestPath(copy);
  const copied = sourceFiles(rootDir, copy.dir);
  const manifestExists = fs.existsSync(path.join(rootDir, manifestRel));
  if (copied.length === 0 && !manifestExists) return [];

  const resync = `see src/contracts/AGENTS.md (or run \`pnpm check:contracts -- ${copy.update}\` after an intentional re-sync)`;
  if (!manifestExists) {
    return [`${manifestRel} is missing. Verbatim ${copy.kind} require a SHA-256 manifest; ${resync}.`];
  }

  let parsed;
  try {
    parsed = JSON.parse(read(rootDir, manifestRel));
  } catch (error) {
    return [`${manifestRel} is not valid JSON (${error.message}); ${resync}.`];
  }

  if (!parsed || typeof parsed !== "object" || !parsed.files || typeof parsed.files !== "object" || Array.isArray(parsed.files)) {
    return [`${manifestRel} must contain a \`files\` object mapping filenames to SHA-256 hashes. See src/contracts/AGENTS.md.`];
  }

  const problems = [];
  const recorded = parsed.files;

  for (const file of copied) {
    const rel = `${copy.dir}/${file}`;
    if (!(file in recorded)) {
      problems.push(`${rel} is not recorded in ${manifestRel}. ${copy.never}; ${resync}.`);
    } else if (hashFile(rootDir, rel) !== recorded[file]) {
      problems.push(`${rel} SHA-256 does not match ${manifestRel}. ${copy.never}; ${resync}.`);
    }
  }

  for (const file of Object.keys(recorded).sort()) {
    if (!copied.includes(file)) {
      problems.push(`${copy.dir}/${file} is listed in ${manifestRel} but no longer exists; ${resync}.`);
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
  const problems = Object.values(COPIES).flatMap((copy) => checkManifest(copy, rootDir));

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
  const updates = Object.values(COPIES).filter((copy) => process.argv.includes(copy.update));
  if (updates.length > 0) {
    for (const copy of updates) {
      const manifest = writeManifest(copy, DEFAULT_ROOT);
      console.log(`✓ updated ${manifestPath(copy)} (${Object.keys(manifest.files).length} files)`);
    }
    process.exit(0);
  }
  const problems = checkContracts();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    console.error("\nSee src/contracts/AGENTS.md.");
    process.exit(1);
  }
  console.log(
    "✓ qrew1 and formula manifests match, proposed contracts name their upstream issue, every handler has a contract test, and there is no local API spec",
  );
}
