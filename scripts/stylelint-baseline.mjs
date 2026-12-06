#!/usr/bin/env node
/**
 * Ratchet runner for Stylelint design-system enforcement.
 *
 * Stylelint does not ship an ESLint-style bulk-suppressions file, so this script compares
 * per-file, per-rule violation counts against the committed `stylelint-baseline.json`:
 *   - Fails when a file outside the baseline has violations or any rule count rises.
 *   - Fails when any rule count drops or a baselined file is clean/moved, prompting
 *     `pnpm lint:css:baseline` so fixed violations are pruned from the baseline.
 *
 * Usage:
 *   node scripts/stylelint-baseline.mjs            check against stylelint-baseline.json
 *   node scripts/stylelint-baseline.mjs --update   regenerate stylelint-baseline.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import stylelint from "stylelint";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_FILES = ["src/**/*.css"];
const DEFAULT_BASELINE_FILE = "stylelint-baseline.json";

/** Converts a file path into a repo-relative POSIX path. */
export function normalizePosixPath(filePath, rootDir) {
  const rel = path.isAbsolute(filePath) ? path.relative(rootDir, filePath) : filePath;
  return rel.split(path.sep).join("/");
}

/** Returns a deterministic copy of `{ [file]: { [rule]: count } }` with zero entries omitted. */
export function sortNestedCounts(counts) {
  const sorted = {};
  for (const file of Object.keys(counts).sort()) {
    const rules = counts[file];
    if (!rules || typeof rules !== "object") continue;
    const sortedRules = {};
    for (const rule of Object.keys(rules).sort()) {
      const count = rules[rule];
      if (typeof count === "number" && count > 0) {
        sortedRules[rule] = count;
      }
    }
    if (Object.keys(sortedRules).length > 0) {
      sorted[file] = sortedRules;
    }
  }
  return sorted;
}

/** Aggregates total violations, file count, and per-rule totals from a baseline map. */
export function summarizeCounts(counts) {
  let total = 0;
  let files = 0;
  const byRule = {};
  for (const file of Object.keys(counts).sort()) {
    const rules = counts[file];
    if (!rules) continue;
    const ruleNames = Object.keys(rules);
    if (ruleNames.length === 0) continue;
    files += 1;
    for (const rule of ruleNames.sort()) {
      const count = rules[rule];
      total += count;
      byRule[rule] = (byRule[rule] ?? 0) + count;
    }
  }
  return { total, files, byRule };
}

/** Collects sorted per-file/per-rule counts and sample messages from Stylelint results. */
export function collectViolations(results, rootDir) {
  const rawCounts = {};
  const details = {};
  const fatalErrors = [];

  for (const result of results) {
    if (result.ignored) continue;
    const fileKey = result.source
      ? normalizePosixPath(result.source, rootDir)
      : "<unknown>";

    if (result.invalidOptionWarnings?.length) {
      for (const warn of result.invalidOptionWarnings) {
        fatalErrors.push(`${fileKey}: invalid Stylelint option: ${warn.text}`);
      }
    }
    if (result.parseErrors?.length) {
      for (const err of result.parseErrors) {
        fatalErrors.push(`${fileKey}:${err.line ?? 1}: parse error: ${err.text}`);
      }
    }

    for (const warning of result.warnings ?? []) {
      const rule = warning.rule || "CssSyntaxError";
      if (rule === "CssSyntaxError") {
        fatalErrors.push(`${fileKey}:${warning.line}:${warning.column}: ${warning.text}`);
        continue;
      }
      rawCounts[fileKey] ??= {};
      rawCounts[fileKey][rule] = (rawCounts[fileKey][rule] ?? 0) + 1;
      details[fileKey] ??= {};
      details[fileKey][rule] ??= [];
      details[fileKey][rule].push({
        line: warning.line,
        column: warning.column,
        text: warning.text,
      });
    }
  }

  return {
    counts: sortNestedCounts(rawCounts),
    details,
    fatalErrors,
  };
}

/**
 * Compares live Stylelint counts against the committed baseline.
 * Passes only when current counts equal baseline counts everywhere.
 */
export function compareAgainstBaseline(currentCounts, baselineCounts, details = {}) {
  const current = sortNestedCounts(currentCounts);
  const baseline = sortNestedCounts(baselineCounts);

  const unbaselinedFiles = [];
  const increased = [];
  const staleEntries = [];

  const allFiles = Array.from(
    new Set([...Object.keys(current), ...Object.keys(baseline)]),
  ).sort();

  for (const file of allFiles) {
    const currRules = current[file];
    const baseRules = baseline[file];

    if (currRules && !baseRules) {
      unbaselinedFiles.push({
        file,
        rules: currRules,
        messages: details[file] ?? {},
      });
      continue;
    }

    if (!currRules && baseRules) {
      staleEntries.push({
        file,
        kind: "file-clean-or-moved",
        rules: baseRules,
      });
      continue;
    }

    const allRules = Array.from(
      new Set([...Object.keys(currRules), ...Object.keys(baseRules)]),
    ).sort();

    for (const rule of allRules) {
      const currCount = currRules[rule] ?? 0;
      const baseCount = baseRules[rule] ?? 0;
      if (currCount > baseCount) {
        increased.push({
          file,
          rule,
          baseline: baseCount,
          current: currCount,
          messages: details[file]?.[rule] ?? [],
        });
      } else if (currCount < baseCount) {
        staleEntries.push({
          file,
          kind: "count-dropped",
          rule,
          baseline: baseCount,
          current: currCount,
        });
      }
    }
  }

  const ok =
    unbaselinedFiles.length === 0 &&
    increased.length === 0 &&
    staleEntries.length === 0;

  return {
    ok,
    unbaselinedFiles,
    increased,
    staleEntries,
  };
}

/** Formats baseline JSON deterministically with a trailing newline. */
export function formatBaseline(counts) {
  return `${JSON.stringify(sortNestedCounts(counts), null, 2)}\n`;
}

/** Formats a human-readable report for ratchet failures. */
export function formatFailureReport(comparison) {
  const lines = [];

  if (comparison.unbaselinedFiles.length > 0) {
    lines.push("Stylelint violations in files not listed in stylelint-baseline.json:");
    for (const entry of comparison.unbaselinedFiles) {
      const ruleSummary = Object.entries(entry.rules)
        .map(([rule, count]) => `${rule} (${count})`)
        .join(", ");
      lines.push(`  - ${entry.file}: ${ruleSummary}`);
      for (const [rule, msgs] of Object.entries(entry.messages)) {
        for (const m of msgs.slice(0, 5)) {
          lines.push(`      ${m.line}:${m.column} [${rule}] ${m.text}`);
        }
        if (msgs.length > 5) {
          lines.push(`      ... and ${msgs.length - 5} more for ${rule}`);
        }
      }
    }
  }

  if (comparison.increased.length > 0) {
    if (lines.length > 0) lines.push("");
    lines.push("Stylelint violation counts increased above stylelint-baseline.json:");
    for (const item of comparison.increased) {
      lines.push(
        `  - ${item.file} [${item.rule}]: baseline ${item.baseline} -> found ${item.current}`,
      );
      for (const m of item.messages.slice(0, 5)) {
        lines.push(`      ${m.line}:${m.column} ${m.text}`);
      }
      if (item.messages.length > 5) {
        lines.push(`      ... and ${item.messages.length - 5} more`);
      }
    }
  }

  if (comparison.staleEntries.length > 0) {
    if (lines.length > 0) lines.push("");
    lines.push(
      'Stylelint violations dropped or baselined files were cleaned/moved — run "pnpm lint:css:baseline" to update stylelint-baseline.json:',
    );
    for (const stale of comparison.staleEntries) {
      if (stale.kind === "file-clean-or-moved") {
        const prev = Object.entries(stale.rules)
          .map(([r, c]) => `${r}=${c}`)
          .join(", ");
        lines.push(`  - ${stale.file}: now 0 violations or moved/removed (baseline had ${prev})`);
      } else {
        lines.push(
          `  - ${stale.file} [${stale.rule}]: baseline ${stale.baseline} -> found ${stale.current}`,
        );
      }
    }
  }

  return lines.join("\n");
}

/** Runs Stylelint across CSS files and either updates or checks the baseline file. */
export async function runStylelintBaseline(options = {}) {
  const rootDir = path.resolve(options.rootDir ?? DEFAULT_ROOT);
  const files = options.files ?? DEFAULT_FILES;
  const configFile = options.configFile ?? path.join(rootDir, "stylelint.config.mjs");
  const baselinePath = options.baselinePath ?? path.join(rootDir, DEFAULT_BASELINE_FILE);
  const update = Boolean(options.update);

  const lintResult = await stylelint.lint({
    files,
    cwd: rootDir,
    configFile,
    configBasedir: rootDir,
  });

  const { counts, details, fatalErrors } = collectViolations(lintResult.results, rootDir);
  if (fatalErrors.length > 0) {
    return {
      ok: false,
      fatalErrors,
      counts,
      totals: summarizeCounts(counts),
      message: `Stylelint encountered syntax or configuration errors:\n${fatalErrors.map((e) => `  - ${e}`).join("\n")}`,
    };
  }

  const totals = summarizeCounts(counts);

  if (update) {
    fs.writeFileSync(baselinePath, formatBaseline(counts), "utf8");
    return {
      ok: true,
      updated: true,
      counts,
      totals,
      message: `Updated ${normalizePosixPath(baselinePath, rootDir)} (${totals.total} violations across ${totals.files} files).`,
    };
  }

  if (!fs.existsSync(baselinePath)) {
    return {
      ok: false,
      counts,
      totals,
      message: `Missing ${normalizePosixPath(baselinePath, rootDir)}. Run "pnpm lint:css:baseline" to generate it.`,
    };
  }

  let baselineCounts;
  try {
    baselineCounts = JSON.parse(fs.readFileSync(baselinePath, "utf8"));
  } catch (err) {
    return {
      ok: false,
      counts,
      totals,
      message: `Invalid JSON in ${normalizePosixPath(baselinePath, rootDir)}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const comparison = compareAgainstBaseline(counts, baselineCounts, details);
  if (!comparison.ok) {
    return {
      ok: false,
      counts,
      totals,
      comparison,
      message: formatFailureReport(comparison),
    };
  }

  return {
    ok: true,
    counts,
    totals,
    comparison,
    message: `Stylelint baseline OK (${totals.total} baselined violations across ${totals.files} files; 0 new violations).`,
  };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const args = process.argv.slice(2);
  const update = args.includes("--update");
  const baselineIdx = args.indexOf("--baseline");
  const baselinePath = baselineIdx !== -1 && args[baselineIdx + 1]
    ? path.resolve(args[baselineIdx + 1])
    : undefined;

  runStylelintBaseline({ update, baselinePath })
    .then((res) => {
      if (res.ok) {
        console.log(res.message);
      } else {
        console.error(res.message);
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
