#!/usr/bin/env node
/**
 * Validates `docs/schema/qrew1.sql` PostgreSQL DDL invariants:
 *   - All 18 planned E-commerce v1 tables are present and declared in dependency order
 *   - UUID primary keys, BIGINT integer minor-unit money columns (no FLOAT/NUMERIC/DECIMAL)
 *   - CHAR(3) ISO 4217 currency columns with uppercase regex checks
 *   - Composite (tenant_id, office_id) FKs on all office_* tables
 *   - Soft-archive `archived_at` columns + partial unique indexes (`WHERE archived_at IS NULL`)
 *   - Append-only `audit_logs` and `office_stock_movements` (`delta_qty <> 0`)
 *   - `office_product_media` 2 MB (`2097152`) size limit, MIME allowlist, and no `data:` URLs
 *   - Structured `COMMENT ON COLUMN` metadata and matching GIN indexes on every `JSONB` column
 *
 * Usage:
 *   node scripts/check-schema-sql.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_SQL_REL = "docs/schema/qrew1.sql";

export const EXPECTED_TABLES = [
  "subscription_plans",
  "users",
  "sessions",
  "tenants",
  "tenant_members",
  "offices",
  "audit_logs",
  "office_settings",
  "office_staff",
  "office_page_configs",
  "office_products",
  "office_product_media",
  "office_suppliers",
  "office_stock_movements",
  "office_customers",
  "office_orders",
  "office_order_items",
  "office_product_reviews",
];

export const OFFICE_SCOPED_TABLES = EXPECTED_TABLES.filter((name) => name.startsWith("office_"));

export const SOFT_ARCHIVED_UNIQUE_TABLES = [
  "users",
  "tenants",
  "offices",
  "office_staff",
  "office_products",
  "office_product_media",
  "office_suppliers",
  "office_customers",
  "office_orders",
  "office_product_reviews",
];

export const APPEND_ONLY_TABLES = ["audit_logs", "office_stock_movements"];

export const JSONB_KINDS = ["static-versioned", "config-driven-dynamic", "semi-structured"];
export const JSONB_INDEX_PLANS = ["opaque", "gin-jsonb-path-ops", "expression"];

const MONEY_COLUMN_RE = /(?:_minor|_price|_amount|_balance|_cost|price|amount|total|revenue|fee)$/i;
const FORBIDDEN_MONEY_TYPE_RE = /\b(?:FLOAT|DOUBLE|REAL|NUMERIC|DECIMAL)\b/i;

/** Splits SQL text into semicolon-delimited statements, preserving quoted strings and stripping comments. */
export function splitSqlStatements(sql) {
  const statements = [];
  let current = "";
  let inSingleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    const next = sql[i + 1] ?? "";

    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        current += "\n";
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }

    if (inSingleQuote) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += next;
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === "-" && next === "-") {
      inLineComment = true;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i += 1;
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      continue;
    }

    if (ch === ";") {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

/** Splits a comma-separated SQL body at parenthesis depth 0 outside single-quoted strings. */
function splitTopLevelCommas(body) {
  const items = [];
  let current = "";
  let depth = 0;
  let inSingleQuote = false;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    const next = body[i + 1] ?? "";

    if (inSingleQuote) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += next;
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      current += ch;
      continue;
    }

    if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);

    if (ch === "," && depth === 0) {
      const trimmed = current.trim();
      if (trimmed) items.push(trimmed);
      current = "";
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) items.push(tail);
  return items;
}

function unquoteIdentifier(ident) {
  return ident.replace(/^"(.*)"$/, "$1").toLowerCase();
}

function parseColumnList(listStr) {
  return listStr
    .split(",")
    .map((item) => unquoteIdentifier(item.trim()))
    .filter(Boolean);
}

function findMatchingParen(str, openIndex) {
  let depth = 0;
  let inSingleQuote = false;
  for (let i = openIndex; i < str.length; i += 1) {
    const ch = str[i];
    const next = str[i + 1] ?? "";
    if (inSingleQuote) {
      if (ch === "'" && next === "'") i += 1;
      else if (ch === "'") inSingleQuote = false;
      continue;
    }
    if (ch === "'") {
      inSingleQuote = true;
      continue;
    }
    if (ch === "(") depth += 1;
    else if (ch === ")") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractColumnType(rest) {
  const tokens = [];
  let i = 0;
  const s = rest.trim();
  const stopWords = new Set([
    "NOT",
    "NULL",
    "PRIMARY",
    "UNIQUE",
    "CHECK",
    "DEFAULT",
    "REFERENCES",
    "CONSTRAINT",
    "GENERATED",
  ]);

  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i += 1;
    if (i >= s.length) break;
    const wordMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (!wordMatch) break;
    const word = wordMatch[0];
    if (stopWords.has(word.toUpperCase())) break;
    i += word.length;

    let token = word;
    const afterWord = s.slice(i).match(/^\s*\(([^)]+)\)/);
    if (afterWord) {
      token += `(${afterWord[1].replace(/\s+/g, "")})`;
      i += afterWord[0].length;
    }
    tokens.push(token.toUpperCase());
  }

  return tokens.join(" ");
}

/** Parses CREATE TABLE, CREATE INDEX, and COMMENT ON COLUMN statements from PostgreSQL DDL. */
export function parseSqlSchema(sql) {
  const statements = splitSqlStatements(sql);
  const tables = new Map();
  const tableOrder = [];
  const indexes = [];
  const comments = [];

  for (const stmt of statements) {
    const tableMatch = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?([a-zA-Z0-9_]+)"?\.)?"?([a-zA-Z0-9_]+)"?\s*\(/i.exec(
      stmt,
    );
    if (tableMatch) {
      const tableName = tableMatch[2].toLowerCase();
      const openParen = stmt.indexOf("(", tableMatch.index);
      const closeParen = findMatchingParen(stmt, openParen);
      const body = closeParen > openParen ? stmt.slice(openParen + 1, closeParen) : "";
      const entries = splitTopLevelCommas(body);

      const columns = new Map();
      const primaryKeys = [];
      const foreignKeys = [];
      const uniques = [];
      const checks = [];

      for (const entry of entries) {
        const trimmed = entry.trim();
        if (/^(?:CONSTRAINT\s+"?[a-zA-Z0-9_]+"?\s+)?(?:PRIMARY\s+KEY|FOREIGN\s+KEY|UNIQUE|CHECK)\b/i.test(trimmed)) {
          const pkMatch = /PRIMARY\s+KEY\s*\(([^)]+)\)/i.exec(trimmed);
          if (pkMatch) {
            primaryKeys.push(...parseColumnList(pkMatch[1]));
          }
          const fkMatch =
            /FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+(?:"?[a-zA-Z0-9_]+"?\.)?"?([a-zA-Z0-9_]+)"?\s*\(([^)]+)\)/i.exec(
              trimmed,
            );
          if (fkMatch) {
            foreignKeys.push({
              columns: parseColumnList(fkMatch[1]),
              targetTable: fkMatch[2].toLowerCase(),
              targetColumns: parseColumnList(fkMatch[3]),
              raw: trimmed,
            });
          }
          const uqMatch = /UNIQUE\s*\(([^)]+)\)/i.exec(trimmed);
          if (uqMatch) {
            uniques.push(parseColumnList(uqMatch[1]));
          }
          if (/\bCHECK\s*\(/i.test(trimmed)) {
            checks.push(trimmed);
          }
          continue;
        }

        const colMatch = /^"?([a-zA-Z0-9_]+)"?\s+([\s\S]+)$/.exec(trimmed);
        if (!colMatch) continue;
        const colName = colMatch[1].toLowerCase();
        const rest = colMatch[2];
        const colType = extractColumnType(rest);
        const isPrimaryKey = /\bPRIMARY\s+KEY\b/i.test(rest);
        const notNull = /\bNOT\s+NULL\b/i.test(rest) || isPrimaryKey;

        if (isPrimaryKey) primaryKeys.push(colName);

        const inlineRef =
          /\bREFERENCES\s+(?:"?[a-zA-Z0-9_]+"?\.)?"?([a-zA-Z0-9_]+)"?\s*\(([^)]+)\)/i.exec(rest);
        if (inlineRef) {
          foreignKeys.push({
            columns: [colName],
            targetTable: inlineRef[1].toLowerCase(),
            targetColumns: parseColumnList(inlineRef[2]),
            raw: trimmed,
          });
        }

        if (/\bCHECK\s*\(/i.test(rest)) {
          checks.push(trimmed);
        }
        if (/\bUNIQUE\b/i.test(rest)) {
          uniques.push([colName]);
        }

        columns.set(colName, {
          name: colName,
          type: colType,
          notNull,
          isPrimaryKey,
          raw: trimmed,
        });
      }

      tables.set(tableName, {
        name: tableName,
        columns,
        primaryKeys,
        foreignKeys,
        uniques,
        checks,
      });
      tableOrder.push(tableName);
      continue;
    }

    const indexMatch =
      /^CREATE\s+(UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?([a-zA-Z0-9_]+)"?)\s+ON\s+(?:"?[a-zA-Z0-9_]+"?\.)?"?([a-zA-Z0-9_]+)"?\s*(?:USING\s+([a-zA-Z0-9_]+)\s*)?\(/i.exec(
        stmt,
      );
    if (indexMatch) {
      const unique = Boolean(indexMatch[1]);
      const indexName = indexMatch[2].toLowerCase();
      const tableName = indexMatch[3].toLowerCase();
      const using = (indexMatch[4] ?? "btree").toLowerCase();
      const openParen = stmt.indexOf("(", indexMatch.index);
      const closeParen = findMatchingParen(stmt, openParen);
      const columnsExpr = closeParen > openParen ? stmt.slice(openParen + 1, closeParen).trim() : "";
      const after = closeParen > openParen ? stmt.slice(closeParen + 1).trim() : "";
      const whereMatch = /^WHERE\s+([\s\S]+)$/i.exec(after);
      indexes.push({
        name: indexName,
        table: tableName,
        unique,
        using,
        columnsExpr,
        whereClause: whereMatch ? whereMatch[1].trim() : null,
        raw: stmt,
      });
      continue;
    }

    const commentMatch =
      /^COMMENT\s+ON\s+COLUMN\s+(?:"?[a-zA-Z0-9_]+"?\.)?"?([a-zA-Z0-9_]+)"?\."?([a-zA-Z0-9_]+)"?\s+IS\s+'([\s\S]*)'$/i.exec(
        stmt,
      );
    if (commentMatch) {
      comments.push({
        table: commentMatch[1].toLowerCase(),
        column: commentMatch[2].toLowerCase(),
        comment: commentMatch[3].replace(/''/g, "'"),
      });
    }
  }

  return { tables, tableOrder, indexes, comments };
}

/** Parses structured `jsonb: key=val; ... | description` metadata from a column comment. */
export function parseJsonbComment(commentText) {
  if (typeof commentText !== "string") return null;
  const trimmed = commentText.trim();
  if (!trimmed.toLowerCase().startsWith("jsonb:")) return null;

  const [metaPart, ...descParts] = trimmed.slice(6).split("|");
  const description = descParts.join("|").trim();
  const fields = {};
  for (const segment of metaPart.split(";")) {
    const part = segment.trim();
    if (!part) continue;
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    fields[key] = val;
  }

  return {
    kind: fields.kind ?? "",
    schema: fields.schema ?? "",
    field: fields.field ?? null,
    collection: fields.collection ?? null,
    contract: fields.contract ?? "",
    index: fields.index ?? "",
    description,
  };
}

/** Validates parsed DDL against Qrew E-commerce v1 database invariants. Returns an array of error strings. */
export function validateSqlSchema(sql, { rootDir = null, contracts = null } = {}) {
  const parsed = parseSqlSchema(sql);
  const errors = [];

  for (const expectedTable of EXPECTED_TABLES) {
    if (!parsed.tables.has(expectedTable)) {
      errors.push(`Missing required table "${expectedTable}".`);
    }
  }

  const declaredBefore = new Set();
  for (const tableName of parsed.tableOrder) {
    declaredBefore.add(tableName);
    const table = parsed.tables.get(tableName);

    if (table.primaryKeys.length === 0) {
      errors.push(`Table "${tableName}" must declare an explicit PRIMARY KEY.`);
    }

    for (const pk of table.primaryKeys) {
      const col = table.columns.get(pk);
      if (col && col.type !== "UUID") {
        errors.push(`Primary key "${tableName}.${pk}" must use UUID (found "${col.type}").`);
      }
    }

    for (const fk of table.foreignKeys) {
      if (!declaredBefore.has(fk.targetTable)) {
        errors.push(
          `Foreign key on "${tableName}" references "${fk.targetTable}" before it is declared.`,
        );
      }
    }

    for (const col of table.columns.values()) {
      const isMoneyCol = MONEY_COLUMN_RE.test(col.name);
      if (isMoneyCol) {
        if (FORBIDDEN_MONEY_TYPE_RE.test(col.type)) {
          errors.push(
            `Money column "${tableName}.${col.name}" must use BIGINT minor units, never "${col.type}".`,
          );
        } else if (col.type !== "BIGINT") {
          errors.push(
            `Money column "${tableName}.${col.name}" must use BIGINT minor units (found "${col.type}").`,
          );
        }
      }

      if (col.name === "currency") {
        const normalizedType = col.type.replace(/^CHARACTER\(/, "CHAR(");
        if (normalizedType !== "CHAR(3)") {
          errors.push(
            `Currency column "${tableName}.currency" must be CHAR(3) ISO 4217 (found "${col.type}").`,
          );
        }
        const hasRegexCheck = table.checks.some(
          (chk) => /\bcurrency\b/i.test(chk) && /\^\[A-Z\]\{3\}\$/.test(chk),
        );
        if (!hasRegexCheck) {
          errors.push(
            `Currency column "${tableName}.currency" must enforce uppercase 3-letter ISO 4217 CHECK.`,
          );
        }
      }
    }
  }

  for (const tableName of OFFICE_SCOPED_TABLES) {
    const table = parsed.tables.get(tableName);
    if (!table) continue;

    const tenantCol = table.columns.get("tenant_id");
    const officeCol = table.columns.get("office_id");
    if (!tenantCol || tenantCol.type !== "UUID" || !tenantCol.notNull) {
      errors.push(`Office table "${tableName}" must define "tenant_id UUID NOT NULL".`);
    }
    if (!officeCol || officeCol.type !== "UUID" || !officeCol.notNull) {
      errors.push(`Office table "${tableName}" must define "office_id UUID NOT NULL".`);
    }

    const hasCompositeOfficeFk = table.foreignKeys.some(
      (fk) =>
        fk.targetTable === "offices" &&
        fk.columns.join(",") === "tenant_id,office_id" &&
        fk.targetColumns.join(",") === "tenant_id,id",
    );
    if (!hasCompositeOfficeFk) {
      errors.push(
        `Office table "${tableName}" must have a composite FOREIGN KEY (tenant_id, office_id) REFERENCES offices (tenant_id, id).`,
      );
    }
  }

  for (const tableName of SOFT_ARCHIVED_UNIQUE_TABLES) {
    const table = parsed.tables.get(tableName);
    if (!table) continue;
    const archivedCol = table.columns.get("archived_at");
    if (!archivedCol || archivedCol.type !== "TIMESTAMPTZ" || archivedCol.notNull) {
      errors.push(
        `Soft-archived table "${tableName}" must define a nullable "archived_at TIMESTAMPTZ" column.`,
      );
    }
    const hasPartialUnique = parsed.indexes.some(
      (idx) =>
        idx.table === tableName &&
        idx.unique &&
        idx.whereClause &&
        /\barchived_at\s+IS\s+NULL\b/i.test(idx.whereClause),
    );
    if (!hasPartialUnique) {
      errors.push(
        `Soft-archived table "${tableName}" must define at least one partial unique index with "WHERE archived_at IS NULL".`,
      );
    }
  }

  for (const tableName of APPEND_ONLY_TABLES) {
    const table = parsed.tables.get(tableName);
    if (!table) continue;
    if (table.columns.has("updated_at") || table.columns.has("archived_at")) {
      errors.push(
        `Append-only table "${tableName}" must not have "updated_at" or "archived_at" columns.`,
      );
    }
    if (!table.columns.has("created_at")) {
      errors.push(`Append-only table "${tableName}" must define "created_at".`);
    }
  }

  const stockMovements = parsed.tables.get("office_stock_movements");
  if (stockMovements) {
    const deltaCol = stockMovements.columns.get("delta_qty");
    if (!deltaCol || !["INTEGER", "INT", "INT4"].includes(deltaCol.type)) {
      errors.push(`"office_stock_movements.delta_qty" must be a signed INTEGER column.`);
    }
    const hasNonZeroCheck = stockMovements.checks.some((chk) =>
      /\bdelta_qty\s*(?:<>|!=)\s*0\b/i.test(chk),
    );
    if (!hasNonZeroCheck) {
      errors.push(`"office_stock_movements" must enforce CHECK (delta_qty <> 0).`);
    }
  }

  const mediaTable = parsed.tables.get("office_product_media");
  if (mediaTable) {
    const hasSizeLimit = mediaTable.checks.some((chk) =>
      /\bsize_bytes\b[\s\S]*<=\s*2097152\b/i.test(chk),
    );
    if (!hasSizeLimit) {
      errors.push(`"office_product_media" must enforce CHECK (size_bytes <= 2097152).`);
    }
    const hasMimeAllowlist = mediaTable.checks.some(
      (chk) =>
        /\bmime_type\b/i.test(chk) &&
        chk.includes("image/jpeg") &&
        chk.includes("image/png") &&
        chk.includes("image/webp"),
    );
    if (!hasMimeAllowlist) {
      errors.push(
        `"office_product_media" must restrict mime_type to ('image/jpeg', 'image/png', 'image/webp').`,
      );
    }
    const hasNoDataUrlCheck = mediaTable.checks.some((chk) =>
      /\burl\b[\s\S]*NOT\s+LIKE\s+'data:%'/i.test(chk),
    );
    if (!hasNoDataUrlCheck) {
      errors.push(`"office_product_media" must forbid inline data: URLs in url CHECK constraint.`);
    }
  }

  const commentMap = new Map();
  for (const item of parsed.comments) {
    commentMap.set(`${item.table}.${item.column}`, item.comment);
  }

  for (const [tableName, table] of parsed.tables) {
    for (const col of table.columns.values()) {
      if (col.type !== "JSONB") continue;
      const key = `${tableName}.${col.name}`;
      const rawComment = commentMap.get(key);
      if (!rawComment) {
        errors.push(`JSONB column "${key}" is missing a structured COMMENT ON COLUMN.`);
        continue;
      }
      const meta = parseJsonbComment(rawComment);
      if (!meta) {
        errors.push(`JSONB column "${key}" comment must start with "jsonb: ...".`);
        continue;
      }
      if (!JSONB_KINDS.includes(meta.kind)) {
        errors.push(
          `JSONB column "${key}" has invalid kind "${meta.kind}" (expected ${JSONB_KINDS.join(" | ")}).`,
        );
      }
      if (!meta.schema) {
        errors.push(`JSONB column "${key}" comment must name a Zod schema ("schema=...").`);
      }
      if (!meta.contract || !meta.contract.startsWith("src/contracts/")) {
        errors.push(
          `JSONB column "${key}" comment must reference a file under "src/contracts/" ("contract=...").`,
        );
      } else if (rootDir && !fs.existsSync(path.join(rootDir, meta.contract))) {
        errors.push(`JSONB column "${key}" contract file "${meta.contract}" does not exist.`);
      }
      if (!JSONB_INDEX_PLANS.includes(meta.index)) {
        errors.push(
          `JSONB column "${key}" has invalid index plan "${meta.index}" (expected ${JSONB_INDEX_PLANS.join(" | ")}).`,
        );
      } else if (meta.index === "gin-jsonb-path-ops") {
        const hasGin = parsed.indexes.some(
          (idx) =>
            idx.table === tableName &&
            idx.using === "gin" &&
            idx.columnsExpr.toLowerCase().includes(col.name) &&
            idx.columnsExpr.toLowerCase().includes("jsonb_path_ops"),
        );
        if (!hasGin) {
          errors.push(
            `JSONB column "${key}" declares index=gin-jsonb-path-ops but has no matching GIN (jsonb_path_ops) index.`,
          );
        }
      }

      if (contracts && meta.schema) {
        const exported = contracts[meta.schema];
        if (!exported || typeof exported !== "object" || !("_zod" in exported)) {
          errors.push(
            `JSONB column "${key}" references Zod export "${meta.schema}", which was not found in src/contracts/.`,
          );
        } else if (meta.field) {
          const shape = exported.shape ?? exported._zod?.def?.shape;
          if (!shape || !shape[meta.field]) {
            errors.push(
              `JSONB column "${key}" references field "${meta.field}" on "${meta.schema}", which does not exist.`,
            );
          }
        }
      }
    }
  }

  return errors;
}

/** Loads `src/contracts/index.ts` using Node 22 TypeScript resolution hooks. */
export async function loadContractsModule(rootDir = DEFAULT_ROOT) {
  const { registerTsHooks } = await import("./generate-openapi.mjs");
  registerTsHooks();
  const contractsUrl = pathToFileURL(path.join(rootDir, "src/contracts/index.ts")).href;
  return import(contractsUrl);
}

export async function runSchemaCheckCli({
  rootDir = DEFAULT_ROOT,
  sqlRel = DEFAULT_SQL_REL,
  log = console.log,
  errorLog = console.error,
} = {}) {
  const sqlFull = path.join(rootDir, sqlRel);
  if (!fs.existsSync(sqlFull)) {
    errorLog(`Missing SQL DDL file: ${sqlRel}`);
    return 1;
  }

  const sql = fs.readFileSync(sqlFull, "utf8");
  const contracts = await loadContractsModule(rootDir);
  const errors = validateSqlSchema(sql, { rootDir, contracts });
  if (errors.length > 0) {
    errorLog(`Schema validation failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
    for (const err of errors) errorLog(`  - ${err}`);
    return 1;
  }

  const parsed = parseSqlSchema(sql);
  log(
    `Schema DDL OK: ${parsed.tables.size} tables, ${parsed.indexes.length} indexes, ${parsed.comments.length} JSONB column contracts verified.`,
  );
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const code = await runSchemaCheckCli();
  process.exit(code);
}
