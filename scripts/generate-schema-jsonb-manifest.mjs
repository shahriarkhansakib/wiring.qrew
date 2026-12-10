#!/usr/bin/env node
/**
 * Generates `docs/schema/jsonb-manifest.json` linking every `JSONB` column in
 * `docs/schema/qrew1.sql` to its Zod 4 contract and `z.toJSONSchema()` (Draft 2020-12) output.
 *
 * Usage:
 *   node scripts/generate-schema-jsonb-manifest.mjs           write docs/schema/jsonb-manifest.json
 *   node scripts/generate-schema-jsonb-manifest.mjs --check   exit non-zero if manifest is stale
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  DEFAULT_SQL_REL,
  loadContractsModule,
  parseJsonbComment,
  parseSqlSchema,
} from "./check-schema-sql.mjs";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_MANIFEST_REL = "docs/schema/jsonb-manifest.json";

function resolveTargetSchema(contracts, meta, columnKey) {
  const base = contracts[meta.schema];
  if (!base || typeof base !== "object" || !("_zod" in base)) {
    throw new Error(`JSONB column "${columnKey}" references missing Zod schema "${meta.schema}".`);
  }

  let resolved = base;
  if (meta.field) {
    const shape = base.shape ?? base._zod?.def?.shape;
    if (!shape || !shape[meta.field]) {
      throw new Error(
        `JSONB column "${columnKey}" references missing field "${meta.field}" on "${meta.schema}".`,
      );
    }
    resolved = shape[meta.field];
  }

  if (meta.collection === "array") {
    resolved = z.array(resolved);
  }

  return resolved;
}

/** Builds the deterministic JSONB manifest object from `docs/schema/qrew1.sql` and `src/contracts/`. */
export async function buildJsonbManifest({
  rootDir = DEFAULT_ROOT,
  sqlRel = DEFAULT_SQL_REL,
} = {}) {
  const sql = fs.readFileSync(path.join(rootDir, sqlRel), "utf8");
  const parsed = parseSqlSchema(sql);
  const contracts = await loadContractsModule(rootDir);

  const commentByCol = new Map();
  for (const item of parsed.comments) {
    commentByCol.set(`${item.table}.${item.column}`, item.comment);
  }

  const columns = {};
  const entries = [];
  for (const [tableName, table] of parsed.tables) {
    for (const col of table.columns.values()) {
      if (col.type === "JSONB") {
        entries.push({ tableName, columnName: col.name, key: `${tableName}.${col.name}` });
      }
    }
  }
  entries.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  for (const { tableName, columnName, key } of entries) {
    const rawComment = commentByCol.get(key);
    if (!rawComment) {
      throw new Error(`JSONB column "${key}" is missing a structured COMMENT ON COLUMN.`);
    }
    const meta = parseJsonbComment(rawComment);
    if (!meta || !meta.schema) {
      throw new Error(`JSONB column "${key}" has an invalid JSONB comment.`);
    }

    const zodSchema = resolveTargetSchema(contracts, meta, key);
    const jsonSchema = z.toJSONSchema(zodSchema, { target: "draft-2020-12" });

    columns[key] = {
      table: tableName,
      column: columnName,
      kind: meta.kind,
      schema: meta.schema,
      ...(meta.field ? { field: meta.field } : {}),
      ...(meta.collection ? { collection: meta.collection } : {}),
      contract: meta.contract,
      indexPlan: meta.index,
      description: meta.description,
      jsonSchema,
    };
  }

  return {
    sourceSql: sqlRel,
    generatedBy: "node scripts/generate-schema-jsonb-manifest.mjs",
    jsonSchemaDialect: "https://json-schema.org/draft/2020-12/schema",
    columnCount: entries.length,
    columns,
  };
}

export async function runJsonbManifestCli({
  rootDir = DEFAULT_ROOT,
  sqlRel = DEFAULT_SQL_REL,
  outputRel = DEFAULT_MANIFEST_REL,
  check = process.argv.includes("--check"),
  log = console.log,
  errorLog = console.error,
} = {}) {
  const manifest = await buildJsonbManifest({ rootDir, sqlRel });
  const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
  const outputFull = path.join(rootDir, outputRel);

  if (check) {
    if (!fs.existsSync(outputFull)) {
      errorLog(`${outputRel} is missing. Run \`pnpm schema:jsonb\` to generate it.`);
      return 1;
    }
    const current = fs.readFileSync(outputFull, "utf8").replace(/\r\n/g, "\n");
    if (current !== serialized) {
      errorLog(`${outputRel} is out of date with ${sqlRel} / src/contracts/. Run \`pnpm schema:jsonb\`.`);
      return 1;
    }
    log(`${outputRel} is up to date (${manifest.columnCount} JSONB columns).`);
    return 0;
  }

  fs.mkdirSync(path.dirname(outputFull), { recursive: true });
  fs.writeFileSync(outputFull, serialized, "utf8");
  log(`Wrote ${outputRel} (${manifest.columnCount} JSONB columns).`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = await runJsonbManifestCli();
  process.exit(code);
}
