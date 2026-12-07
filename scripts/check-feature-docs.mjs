#!/usr/bin/env node
/**
 * Every direct child folder of `src/features/` must have an `AGENTS.md` with the sections below.
 * Run by `pnpm agents:check`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FEATURES_DIR = "src/features";
export const REQUIRED_SECTIONS = ["What", "How", "Why", "Data"];

/** Level-2 headings outside fenced code blocks. */
function headings(text) {
  const withoutFences = text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
  return new Set([...withoutFences.matchAll(/^## +(.*?)\s*$/gm)].map((match) => match[1]));
}

/** An empty folder left behind locally is not a feature: git does not track it. */
function hasFiles(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .some((entry) => !entry.isDirectory() || hasFiles(path.join(dir, entry.name)));
}

export function checkFeatureDocs({ rootDir = DEFAULT_ROOT } = {}) {
  const featuresDir = path.join(rootDir, FEATURES_DIR);
  if (!fs.existsSync(featuresDir)) return [];

  const problems = [];
  for (const entry of fs.readdirSync(featuresDir, { withFileTypes: true })) {
    const dir = path.join(featuresDir, entry.name);
    if (!entry.isDirectory() || !hasFiles(dir)) continue;

    const rel = `${FEATURES_DIR}/${entry.name}/AGENTS.md`;
    const file = path.join(dir, "AGENTS.md");
    const template = REQUIRED_SECTIONS.map((section) => `## ${section}`).join(", ");
    if (!fs.existsSync(file)) {
      problems.push(`${rel} is missing. Add it with the sections ${template}.`);
      continue;
    }
    const found = headings(fs.readFileSync(file, "utf8"));
    const missing = REQUIRED_SECTIONS.filter((section) => !found.has(section));
    if (missing.length > 0) {
      problems.push(`${rel} is missing ${missing.map((s) => `\`## ${s}\``).join(", ")}.`);
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkFeatureDocs();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    console.error("\nSee .agents/references/feature-structure.md.");
    process.exit(1);
  }
  console.log("✓ every feature folder is documented");
}
