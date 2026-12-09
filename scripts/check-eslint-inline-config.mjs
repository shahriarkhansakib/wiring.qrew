#!/usr/bin/env node
/**
 * Run by `pnpm lint`. ESLint's `eslint-comments/no-use` bans inline rule-config comments, but one
 * such comment can switch `no-use` itself off together with any other rule, and no ESLint rule
 * can report that. This scan does.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function findInlineConfigBypasses({ rootDir = DEFAULT_ROOT } = {}) {
  const srcDir = path.join(rootDir, "src");
  const problems = [];
  for (const entry of fs.readdirSync(srcDir, { recursive: true })) {
    const file = String(entry).split(path.sep).join("/");
    if (!/\.[cm]?[jt]sx?$/.test(file)) continue;
    const text = fs.readFileSync(path.join(srcDir, file), "utf8");
    // `/* eslint ... */` configures rules; `eslint-disable` and friends do not match.
    for (const match of text.matchAll(/\/\*\s*eslint\s[\s\S]*?\*\//g)) {
      if (!match[0].includes("eslint-comments/")) continue;
      const line = text.slice(0, match.index).split("\n").length;
      problems.push(`src/${file}:${line} configures an eslint-comments rule inline. Remove the comment.`);
    }
  }
  return problems.sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = findInlineConfigBypasses();
  if (problems.length > 0) {
    console.error(problems.map((problem) => `✗ ${problem}`).join("\n"));
    process.exit(1);
  }
}
