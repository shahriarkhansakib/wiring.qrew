import fs from "node:fs";
import path from "node:path";

export type OpenApiLoadResult =
  | {
      ok: true;
      spec: Record<string, unknown>;
      endpointCount: number;
      schemaCount: number;
      tagCount: number;
    }
  | {
      ok: false;
      reason: string;
      command: "pnpm spec:openapi";
    };

export interface JsonbColumnContract {
  id: string;
  table: string;
  column: string;
  kind: string;
  schema: string;
  field?: string;
  contract: string;
  indexPlan: string;
  description: string;
  jsonSchema: Record<string, unknown>;
}

export type ErdLoadResult =
  | {
      ok: true;
      tableCount: number;
      fkCount: number;
      tableNames: string[];
    }
  | {
      ok: false;
      reason: string;
      command: "pnpm schema:erd";
    };

export type JsonbLoadResult =
  | {
      ok: true;
      sourceSql: string;
      columnCount: number;
      columns: JsonbColumnContract[];
    }
  | {
      ok: false;
      reason: string;
      command: "pnpm schema:jsonb";
    };

export interface DatabaseSchemaAssets {
  erd: ErdLoadResult;
  jsonb: JsonbLoadResult;
}

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete", "head", "options"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Loads and validates the build-time generated OpenAPI 3.1 specification from `public/spec/openapi.json`.
 */
export function loadOpenApiSpec(rootDir: string = process.cwd()): OpenApiLoadResult {
  const specPath = path.join(rootDir, "public", "spec", "openapi.json");
  if (!fs.existsSync(specPath)) {
    return {
      ok: false,
      reason: "OpenAPI specification file (public/spec/openapi.json) was not found.",
      command: "pnpm spec:openapi",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(specPath, "utf8").replace(/^\uFEFF/, ""));
  } catch (err) {
    return {
      ok: false,
      reason: `Failed to parse public/spec/openapi.json: ${err instanceof Error ? err.message : String(err)}`,
      command: "pnpm spec:openapi",
    };
  }

  if (!isPlainObject(parsed) || !isPlainObject(parsed.paths)) {
    return {
      ok: false,
      reason: "public/spec/openapi.json is missing a valid `paths` object.",
      command: "pnpm spec:openapi",
    };
  }

  let endpointCount = 0;
  for (const pathItem of Object.values(parsed.paths)) {
    if (!isPlainObject(pathItem)) continue;
    for (const method of Object.keys(pathItem)) {
      if (HTTP_METHODS.has(method.toLowerCase())) {
        endpointCount += 1;
      }
    }
  }

  const schemasObj = isPlainObject(parsed.components) && isPlainObject(parsed.components.schemas)
    ? parsed.components.schemas
    : {};
  const schemaCount = Object.keys(schemasObj).length;
  const tagCount = Array.isArray(parsed.tags) ? parsed.tags.length : 0;

  return {
    ok: true,
    spec: parsed,
    endpointCount,
    schemaCount,
    tagCount,
  };
}

/**
 * Loads the Liam ERD build (`docs/schema/erd/`) and JSONB contract manifest (`docs/schema/jsonb-manifest.json`).
 */
export function loadDatabaseSchemaAssets(rootDir: string = process.cwd()): DatabaseSchemaAssets {
  return {
    erd: loadErdMetadata(rootDir),
    jsonb: loadJsonbManifest(rootDir),
  };
}

function loadErdMetadata(rootDir: string): ErdLoadResult {
  const erdDir = path.join(rootDir, "docs", "schema", "erd");
  const indexHtml = path.join(erdDir, "index.html");
  const schemaJson = path.join(erdDir, "schema.json");

  if (!fs.existsSync(indexHtml) || !fs.existsSync(schemaJson)) {
    return {
      ok: false,
      reason: "Liam ERD static build is missing from docs/schema/erd/ (index.html or schema.json).",
      command: "pnpm schema:erd",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(schemaJson, "utf8").replace(/^\uFEFF/, ""));
  } catch (err) {
    return {
      ok: false,
      reason: `Failed to parse docs/schema/erd/schema.json: ${err instanceof Error ? err.message : String(err)}`,
      command: "pnpm schema:erd",
    };
  }

  if (!isPlainObject(parsed) || !isPlainObject(parsed.tables)) {
    return {
      ok: false,
      reason: "docs/schema/erd/schema.json is missing a valid `tables` object.",
      command: "pnpm schema:erd",
    };
  }

  const tableEntries = Object.values(parsed.tables);
  const tableNames = Object.keys(parsed.tables).sort();
  let fkCount = 0;

  for (const table of tableEntries) {
    if (!isPlainObject(table) || !isPlainObject(table.constraints)) continue;
    for (const constraint of Object.values(table.constraints)) {
      if (!isPlainObject(constraint)) continue;
      const type = String(constraint.type ?? "").toUpperCase();
      if (type === "FOREIGN KEY" || type === "FOREIGN_KEY") {
        fkCount += 1;
      }
    }
  }

  return {
    ok: true,
    tableCount: tableNames.length,
    fkCount,
    tableNames,
  };
}

function loadJsonbManifest(rootDir: string): JsonbLoadResult {
  const manifestPath = path.join(rootDir, "docs", "schema", "jsonb-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    return {
      ok: false,
      reason: "JSONB contract manifest (docs/schema/jsonb-manifest.json) was not found.",
      command: "pnpm schema:jsonb",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8").replace(/^\uFEFF/, ""));
  } catch (err) {
    return {
      ok: false,
      reason: `Failed to parse docs/schema/jsonb-manifest.json: ${err instanceof Error ? err.message : String(err)}`,
      command: "pnpm schema:jsonb",
    };
  }

  if (!isPlainObject(parsed) || !isPlainObject(parsed.columns)) {
    return {
      ok: false,
      reason: "docs/schema/jsonb-manifest.json is missing a valid `columns` map.",
      command: "pnpm schema:jsonb",
    };
  }

  const columns: JsonbColumnContract[] = Object.entries(parsed.columns).flatMap(
    ([id, entry]) => {
      if (!isPlainObject(entry)) return [];
      return [
        {
          id,
          table: String(entry.table ?? ""),
          column: String(entry.column ?? ""),
          kind: String(entry.kind ?? ""),
          schema: String(entry.schema ?? ""),
          ...(typeof entry.field === "string" ? { field: entry.field } : {}),
          contract: String(entry.contract ?? ""),
          indexPlan: String(entry.indexPlan ?? ""),
          description: String(entry.description ?? ""),
          jsonSchema: isPlainObject(entry.jsonSchema) ? entry.jsonSchema : {},
        },
      ];
    },
  );

  return {
    ok: true,
    sourceSql: typeof parsed.sourceSql === "string" ? parsed.sourceSql : "docs/schema/qrew1.sql",
    columnCount: columns.length,
    columns,
  };
}
