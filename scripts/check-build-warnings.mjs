#!/usr/bin/env node
/**
 * Checks a Next.js / Turbopack production build log for CSS and Turbopack warnings.
 * A clean build of `main` with the `next.config.ts` CSS Module exclusion emits 0 warnings,
 * so failing on any `Turbopack build encountered` line is deliberate to keep the baseline at zero.
 * Exits non-zero when `Parsing CSS source code failed` or `Turbopack build encountered`
 * appears anywhere in the log, printing surrounding lines (including the offending file).
 *
 * Usage:
 *   node scripts/check-build-warnings.mjs <build-log-file>
 *   pnpm build 2>&1 | node scripts/check-build-warnings.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ANSI_ESCAPE_RE = /\u001b\[[0-9;]*m/g;

export const BUILD_WARNING_PATTERNS = [
  "Parsing CSS source code failed",
  "Turbopack build encountered",
];

function stripAnsi(text) {
  return text.replace(ANSI_ESCAPE_RE, "");
}

/**
 * Finds build warning blocks in `logText` and returns formatted diagnostic strings.
 * Empty array means the build log is clean.
 */
export function checkBuildWarnings(logText) {
  if (typeof logText !== "string") {
    throw new TypeError("Build log input must be a string");
  }

  const lines = stripAnsi(logText).replace(/\r\n?/g, "\n").split("\n");
  const problems = [];
  let lastReportedEnd = -1;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const matched = BUILD_WARNING_PATTERNS.some((pattern) => line.includes(pattern));
    if (!matched) continue;

    // Avoid duplicating lines from the same Turbopack warning block.
    if (i <= lastReportedEnd) continue;

    const start = Math.max(0, i - 3);
    const end = Math.min(lines.length - 1, i + 4);
    lastReportedEnd = end;

    const snippet = lines
      .slice(start, end + 1)
      .filter((entry) => entry.trim().length > 0)
      .join("\n");
    problems.push(`Build warning at line ${i + 1}:\n${snippet}`);
  }

  return problems;
}

function readCliInput(args) {
  const target = args[0];
  if (target && target !== "-") {
    const full = path.resolve(process.cwd(), target);
    if (!fs.existsSync(full)) {
      throw new Error(`Build log file not found: ${target}`);
    }
    return fs.readFileSync(full, "utf8");
  }

  if (!process.stdin.isTTY) {
    return fs.readFileSync(0, "utf8");
  }

  throw new Error("Provide a build log file path or pipe the build output on stdin.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const logText = readCliInput(process.argv.slice(2));
    const problems = checkBuildWarnings(logText);
    if (problems.length > 0) {
      console.error(problems.map((problem) => `✗ ${problem}`).join("\n\n"));
      process.exit(1);
    }
    console.log("✓ No CSS or Turbopack build warnings found");
  } catch (err) {
    console.error(`✗ ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
