#!/usr/bin/env node
/**
 * Builds the interactive Liam ERD static site from `docs/schema/qrew1.sql`
 * into `docs/schema/erd/` (gitignored; ready to mount under `/docs` after #104).
 *
 * Usage:
 *   node scripts/build-schema-erd.mjs
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_SQL_REL } from "./check-schema-sql.mjs";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_ERD_DIR_REL = "docs/schema/erd";

/** Runs `@liam-hq/cli erd build` against `docs/schema/qrew1.sql` and verifies `index.html` + `schema.json`. */
export function buildSchemaErd({
  rootDir = DEFAULT_ROOT,
  sqlRel = DEFAULT_SQL_REL,
  outputDirRel = DEFAULT_ERD_DIR_REL,
} = {}) {
  const sqlFull = path.join(rootDir, sqlRel);
  if (!fs.existsSync(sqlFull)) {
    throw new Error(`Missing SQL DDL file: ${sqlRel}`);
  }

  const outputFull = path.join(rootDir, outputDirRel);
  const binName = process.platform === "win32" ? "liam.cmd" : "liam";
  const liamBin = path.join(rootDir, "node_modules", ".bin", binName);
  if (!fs.existsSync(liamBin)) {
    throw new Error(`Missing @liam-hq/cli binary at ${liamBin}. Run \`pnpm install\` first.`);
  }

  execFileSync(
    liamBin,
    ["erd", "build", "--format", "postgres", "--input", sqlRel, "--output-dir", outputDirRel],
    {
      cwd: rootDir,
      stdio: "inherit",
      shell: process.platform === "win32",
    },
  );

  const indexHtml = path.join(outputFull, "index.html");
  const schemaJson = path.join(outputFull, "schema.json");
  if (!fs.existsSync(indexHtml) || !fs.existsSync(schemaJson)) {
    throw new Error(`Liam ERD build did not produce index.html and schema.json in ${outputDirRel}.`);
  }

  const parsed = JSON.parse(fs.readFileSync(schemaJson, "utf8"));
  const tableCount = Object.keys(parsed.tables ?? {}).length;
  return { outputDirRel, tableCount };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { outputDirRel, tableCount } = buildSchemaErd();
  console.log(`Built Liam ERD in ${outputDirRel} (${tableCount} tables).`);
}
