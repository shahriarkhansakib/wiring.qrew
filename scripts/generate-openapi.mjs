#!/usr/bin/env node
/**
 * Generates an OpenAPI 3.1.0 specification (`public/spec/openapi.json`) directly from
 * `src/contracts/` Zod 4 schemas and the typed endpoint registry (`src/contracts/registry/`).
 *
 * Usage:
 *   node scripts/generate-openapi.mjs           write public/spec/openapi.json
 *   node scripts/generate-openapi.mjs --check   exit non-zero if generated output differs or a
 *                                               mock route is missing from the registry
 */
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_OUTPUT_REL = "public/spec/openapi.json";
const HTTP_METHOD_ORDER = ["get", "post", "put", "patch", "delete"];

const STATUS_DESCRIPTIONS = {
  200: "OK",
  201: "Created",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  422: "Unprocessable Entity",
  500: "Internal Server Error",
  503: "Service Unavailable",
};

let tsHooksRegistered = false;

/** Register Node 22 module hooks so extensionless relative TS imports resolve cleanly. */
export function registerTsHooks() {
  if (tsHooksRegistered) return;
  tsHooksRegistered = true;
  registerHooks({
    resolve(specifier, context, next) {
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        context.parentURL?.startsWith("file:")
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const base = path.resolve(parentDir, specifier);
        if (specifier.endsWith(".ts") && fs.existsSync(base)) {
          return { url: pathToFileURL(base).href, format: "module-typescript", shortCircuit: true };
        }
        if (!path.extname(specifier)) {
          if (fs.existsSync(`${base}.ts`)) {
            return {
              url: pathToFileURL(`${base}.ts`).href,
              format: "module-typescript",
              shortCircuit: true,
            };
          }
          const indexTs = path.join(base, "index.ts");
          if (fs.existsSync(indexTs)) {
            return {
              url: pathToFileURL(indexTs).href,
              format: "module-typescript",
              shortCircuit: true,
            };
          }
        }
      } else if (specifier.startsWith("file:") && specifier.endsWith(".ts")) {
        return { url: specifier, format: "module-typescript", shortCircuit: true };
      }
      return next(specifier, context);
    },
  });
}

function asciiCompare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isZodSchema(value) {
  return Boolean(value && typeof value === "object" && "_zod" in value);
}

/** Recursively removes `$schema` metadata keys emitted by `z.toJSONSchema()`. */
export function stripSchemaMeta(node) {
  if (Array.isArray(node)) {
    return node.map(stripSchemaMeta);
  }
  if (!node || typeof node !== "object") {
    return node;
  }
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "$schema") continue;
    out[key] = stripSchemaMeta(value);
  }
  return out;
}

/** Converts a Zod 4 schema to an OpenAPI 3.1 (JSON Schema Draft 2020-12) object. */
export function toSchemaObject(zodSchema, { io = "output" } = {}) {
  const raw = z.toJSONSchema(zodSchema, { target: "draft-2020-12", io });
  return stripSchemaMeta(raw);
}

function extractPathParams(routePath) {
  const matches = [...routePath.matchAll(/\{([^}]+)\}/g)];
  return matches.map((m) => m[1]);
}

function toComponentName(exportName) {
  return exportName.endsWith("Schema") ? exportName.slice(0, -6) : exportName;
}

/**
 * Loads `src/contracts/index.ts` and `src/contracts/registry/index.ts`, returning endpoints,
 * domain descriptions, and a `Map<ZodType, string>` of canonical component schema names.
 */
export async function loadContractsAndRegistry(rootDir = DEFAULT_ROOT) {
  registerTsHooks();
  const contractsUrl = pathToFileURL(path.join(rootDir, "src/contracts/index.ts")).href;
  const registryUrl = pathToFileURL(path.join(rootDir, "src/contracts/registry/index.ts")).href;
  const [contractsMod, registryMod] = await Promise.all([
    import(contractsUrl),
    import(registryUrl),
  ]);

  const namedSchemas = new Map();
  for (const [exportName, exported] of Object.entries(contractsMod)) {
    if (!isZodSchema(exported)) continue;
    const candidate = toComponentName(exportName);
    const existing = namedSchemas.get(exported);
    if (!existing || candidate.length < existing.length) {
      namedSchemas.set(exported, candidate);
    }
  }

  return {
    contracts: contractsMod,
    endpoints: registryMod.API_ENDPOINTS,
    domainDescriptions: registryMod.DOMAIN_DESCRIPTIONS ?? {},
    namedSchemas,
  };
}

function validateEndpoint(ep, seenMethods, seenOps) {
  if (!ep || typeof ep !== "object") {
    throw new Error("Invalid endpoint definition: expected an object.");
  }
  const method = String(ep.method ?? "").toLowerCase();
  if (!HTTP_METHOD_ORDER.includes(method)) {
    throw new Error(`Invalid HTTP method "${ep.method}" on "${ep.path ?? "(unknown)"}".`);
  }
  if (typeof ep.path !== "string" || !ep.path.startsWith("/api/v1/")) {
    throw new Error(`Endpoint path "${ep.path}" must start with "/api/v1/".`);
  }
  if (/\/:[a-zA-Z0-9_]+/.test(ep.path)) {
    throw new Error(`Endpoint path "${ep.path}" uses ":param" syntax; use "{param}" instead.`);
  }
  if (!ep.operationId || typeof ep.operationId !== "string") {
    throw new Error(`Endpoint ${method.toUpperCase()} ${ep.path} is missing an operationId.`);
  }

  const methodKey = `${method} ${ep.path}`;
  if (seenMethods.has(methodKey)) {
    throw new Error(`Duplicate endpoint registration: ${method.toUpperCase()} ${ep.path}`);
  }
  seenMethods.add(methodKey);

  if (seenOps.has(ep.operationId)) {
    throw new Error(`Duplicate operationId "${ep.operationId}" (${method.toUpperCase()} ${ep.path}).`);
  }
  seenOps.add(ep.operationId);

  const pathPlaceholders = extractPathParams(ep.path);
  const uniquePlaceholders = new Set(pathPlaceholders);
  if (uniquePlaceholders.size !== pathPlaceholders.length) {
    throw new Error(`Duplicate path parameter placeholder in "${ep.path}".`);
  }
  const paramKeys = ep.params ? Object.keys(ep.params.shape) : [];
  const paramSet = new Set(paramKeys);
  if (uniquePlaceholders.size > 0 && !ep.params) {
    throw new Error(`Endpoint ${method.toUpperCase()} ${ep.path} is missing a params Zod schema.`);
  }
  for (const name of uniquePlaceholders) {
    if (!paramSet.has(name)) {
      throw new Error(
        `Endpoint ${method.toUpperCase()} ${ep.path} is missing param "${name}" in params schema.`,
      );
    }
  }
  for (const key of paramKeys) {
    if (!uniquePlaceholders.has(key)) {
      throw new Error(
        `Endpoint ${method.toUpperCase()} ${ep.path} declares extra param "${key}" not present in path.`,
      );
    }
  }

  if (!ep.response || typeof ep.response.status !== "number") {
    throw new Error(`Endpoint ${method.toUpperCase()} ${ep.path} is missing response definition.`);
  }
  if (!Array.isArray(ep.errors)) {
    throw new Error(`Endpoint ${method.toUpperCase()} ${ep.path} must declare an errors array.`);
  }
  if (ep.response.status === 204) {
    if (ep.response.schema !== null) {
      throw new Error(
        `Endpoint ${method.toUpperCase()} ${ep.path} returns 204 and must set response.schema to null.`,
      );
    }
  } else {
    const contentType = ep.response.contentType ?? "application/json";
    if (ep.response.schema === null) {
      if (contentType === "application/json") {
        throw new Error(
          `Endpoint ${method.toUpperCase()} ${ep.path} (${ep.response.status}) is missing a Zod response schema.`,
        );
      }
    } else if (!isZodSchema(ep.response.schema)) {
      throw new Error(
        `Endpoint ${method.toUpperCase()} ${ep.path} (${ep.response.status}) has an invalid response schema.`,
      );
    }
  }
}

function buildSchemaRegistry(namedSchemas, contracts) {
  const components = new Map();

  function registerComponent(baseName, jsonSchema) {
    const serialized = JSON.stringify(jsonSchema);
    if (!components.has(baseName)) {
      components.set(baseName, { schema: jsonSchema, serialized });
      return `#/components/schemas/${baseName}`;
    }
    if (components.get(baseName).serialized === serialized) {
      return `#/components/schemas/${baseName}`;
    }
    const inputName = `${baseName}Input`;
    if (!components.has(inputName)) {
      components.set(inputName, { schema: jsonSchema, serialized });
      return `#/components/schemas/${inputName}`;
    }
    if (components.get(inputName).serialized === serialized) {
      return `#/components/schemas/${inputName}`;
    }
    throw new Error(`Component schema name collision for "${baseName}".`);
  }

  if (contracts?.ApiErrorDetailSchema && isZodSchema(contracts.ApiErrorDetailSchema)) {
    registerComponent("ApiErrorDetail", toSchemaObject(contracts.ApiErrorDetailSchema, { io: "output" }));
  }
  if (contracts?.ApiErrorSchema && isZodSchema(contracts.ApiErrorSchema)) {
    registerComponent("ApiError", toSchemaObject(contracts.ApiErrorSchema, { io: "output" }));
  } else {
    registerComponent("ApiError", {
      type: "object",
      properties: {
        error: {
          type: "object",
          properties: {
            code: { type: "string" },
            message: { type: "string" },
            details: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  field: { type: "string" },
                  message: { type: "string" },
                  code: { type: "string" },
                },
                required: ["message"],
              },
            },
            requestId: { type: "string" },
          },
          required: ["code", "message", "requestId"],
        },
      },
      required: ["error"],
    });
  }

  function refOrInline(zodSchema, io) {
    const jsonSchema = toSchemaObject(zodSchema, { io });
    const knownName = namedSchemas?.get(zodSchema);
    if (!knownName) return jsonSchema;
    let targetName = knownName;
    if (io === "input") {
      const outputSerialized = JSON.stringify(toSchemaObject(zodSchema, { io: "output" }));
      if (outputSerialized !== JSON.stringify(jsonSchema)) {
        targetName = `${knownName}Input`;
      }
    }
    const ref = registerComponent(targetName, jsonSchema);
    return { $ref: ref };
  }

  function toOrderedSchemas() {
    return Object.fromEntries(
      [...components.entries()]
        .sort(([a], [b]) => asciiCompare(a, b))
        .map(([name, entry]) => [name, entry.schema]),
    );
  }

  return { refOrInline, toOrderedSchemas };
}

function buildParameters(ep) {
  const parameters = [];

  if (ep.params) {
    const paramSchema = toSchemaObject(ep.params, { io: "input" });
    const props = paramSchema.properties ?? {};
    for (const name of extractPathParams(ep.path)) {
      parameters.push({
        name,
        in: "path",
        required: true,
        schema: props[name] ?? { type: "string" },
      });
    }
  }

  if (ep.query) {
    const querySchema = toSchemaObject(ep.query, { io: "input" });
    const props = querySchema.properties ?? {};
    const requiredSet = new Set(Array.isArray(querySchema.required) ? querySchema.required : []);
    for (const name of Object.keys(props).sort(asciiCompare)) {
      const propSchema = props[name];
      const hasDefault = Object.prototype.hasOwnProperty.call(propSchema, "default");
      parameters.push({
        name,
        in: "query",
        required: requiredSet.has(name) && !hasDefault,
        schema: propSchema,
      });
    }
  }

  return parameters;
}

/** Builds a deterministic OpenAPI 3.1.0 document from registered endpoints. */
export function buildOpenApiDocument(
  endpoints,
  { namedSchemas = new Map(), domainDescriptions = {}, contracts = null } = {},
) {
  if (!Array.isArray(endpoints) || endpoints.length === 0) {
    throw new Error("Cannot generate OpenAPI spec: endpoint registry is empty.");
  }

  const seenMethods = new Set();
  const seenOps = new Set();
  for (const ep of endpoints) {
    validateEndpoint(ep, seenMethods, seenOps);
  }

  const registry = buildSchemaRegistry(namedSchemas, contracts);
  const pathMap = new Map();
  const domainTags = new Set();

  for (const ep of endpoints) {
    const method = ep.method.toLowerCase();
    domainTags.add(ep.domain);

    const parameters = buildParameters(ep);
    const operation = {
      operationId: ep.operationId,
      summary: ep.summary,
      ...(ep.description ? { description: ep.description } : {}),
      tags: [ep.domain, ep.source],
      "x-qrew-source": ep.source,
      "x-qrew-permission": ep.permission,
      ...(parameters.length > 0 ? { parameters } : {}),
    };

    if (ep.body) {
      const contentType = ep.bodyContentType ?? "application/json";
      operation.requestBody = {
        required: true,
        content: {
          [contentType]: {
            schema: registry.refOrInline(ep.body, "input"),
          },
        },
      };
    } else if (ep.bodyContentType) {
      operation.requestBody = {
        required: true,
        content: {
          [ep.bodyContentType]: {
            schema: { type: "string", format: "binary" },
          },
        },
      };
    }

    const responses = {};
    const successKey = String(ep.response.status);
    if (ep.response.status === 204) {
      responses[successKey] = {
        description: ep.response.description ?? STATUS_DESCRIPTIONS[204],
      };
    } else if (ep.response.schema === null && ep.response.contentType) {
      responses[successKey] = {
        description: ep.response.description ?? STATUS_DESCRIPTIONS[ep.response.status] ?? "Success",
        content: {
          [ep.response.contentType]: {
            schema: { type: "string", format: "binary" },
          },
        },
      };
    } else {
      const contentType = ep.response.contentType ?? "application/json";
      responses[successKey] = {
        description: ep.response.description ?? STATUS_DESCRIPTIONS[ep.response.status] ?? "Success",
        content: {
          [contentType]: {
            schema: registry.refOrInline(ep.response.schema, "output"),
          },
        },
      };
    }

    const sortedErrors = [...ep.errors].sort((a, b) => a.status - b.status);
    for (const errDef of sortedErrors) {
      const statusText = STATUS_DESCRIPTIONS[errDef.status] ?? `HTTP ${errDef.status}`;
      const codeSuffix = errDef.codes?.length ? ` (${errDef.codes.join(", ")})` : "";
      const note = errDef.description ? ` — ${errDef.description}` : "";
      responses[String(errDef.status)] = {
        description: `${statusText}${codeSuffix}${note}`,
        ...(errDef.codes?.length ? { "x-qrew-error-codes": [...errDef.codes] } : {}),
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ApiError" },
          },
        },
      };
    }

    operation.responses = responses;

    if (!pathMap.has(ep.path)) {
      pathMap.set(ep.path, {});
    }
    pathMap.get(ep.path)[method] = operation;
  }

  const orderedPaths = {};
  for (const routePath of [...pathMap.keys()].sort(asciiCompare)) {
    const ops = pathMap.get(routePath);
    const orderedOps = {};
    for (const method of HTTP_METHOD_ORDER) {
      if (ops[method]) orderedOps[method] = ops[method];
    }
    orderedPaths[routePath] = orderedOps;
  }

  const tags = [
    {
      name: "qrew1",
      description: "Contracts copied verbatim from qrew1 packages/contracts/src.",
    },
    {
      name: "proposed",
      description: "Proposed additive contracts designed in wiring.qrew ahead of qrew1 adoption.",
    },
    ...[...domainTags].sort(asciiCompare).map((name) => ({
      name,
      ...(domainDescriptions[name] ? { description: domainDescriptions[name] } : {}),
    })),
  ];

  return {
    openapi: "3.1.0",
    jsonSchemaDialect: "https://json-schema.org/draft/2020-12/schema",
    info: {
      title: "Qrew API Specification",
      version: "1.0.0",
      description:
        "Machine-readable OpenAPI 3.1 specification generated directly from Zod 4 contracts in src/contracts/.",
    },
    servers: [
      {
        url: "/",
        description: "Active application origin (MSW browser mock or qrew1 HTTP backend)",
      },
    ],
    tags,
    paths: orderedPaths,
    components: {
      schemas: registry.toOrderedSchemas(),
    },
  };
}

export function serializeOpenApiDocument(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

export async function generateOpenApi({
  rootDir = DEFAULT_ROOT,
  outputPath = DEFAULT_OUTPUT_REL,
} = {}) {
  const loaded = await loadContractsAndRegistry(rootDir);
  const doc = buildOpenApiDocument(loaded.endpoints, loaded);
  const json = serializeOpenApiDocument(doc);
  const fullPath = path.isAbsolute(outputPath) ? outputPath : path.join(rootDir, outputPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, json, "utf8");
  return {
    doc,
    json,
    outputPath: fullPath,
    endpointCount: loaded.endpoints.length,
    schemaCount: Object.keys(doc.components.schemas).length,
  };
}

const NON_ROUTE_HANDLER_FILES = new Set(["controls.ts", "index.ts", "not-found.ts"]);

/** Every `/api/v1` route the mock backend answers, as `method /api/v1/path/{param}`. */
export function extractMockRoutes(rootDir = DEFAULT_ROOT) {
  const list = (dir, keep) => {
    const full = path.join(rootDir, dir);
    if (!fs.existsSync(full)) return [];
    return fs
      .readdirSync(full)
      .filter(keep)
      .map((f) => path.join(full, f));
  };
  const handlerFiles = [
    ...list("src/mocks/handlers", (f) => f.endsWith(".ts") && !NON_ROUTE_HANDLER_FILES.has(f)),
    ...list("src/mocks", (f) => f.endsWith("-handlers.ts")),
  ];

  const routes = new Set();
  for (const file of handlerFiles) {
    const src = fs.readFileSync(file, "utf8");
    const consts = new Map();
    for (const m of src.matchAll(/^const\s+([A-Z0-9_]+)\s*=\s*"([^"]+)";/gm)) {
      consts.set(m[1], m[2]);
    }
    for (const m of src.matchAll(
      /\bhttp\.(get|post|put|patch|delete)\(\s*(?:"([^"]+)"|`([^`]+)`|([A-Z0-9_]+))\s*,/g,
    )) {
      let raw = m[2] ?? m[3] ?? consts.get(m[4]) ?? "";
      raw = raw.replace(/\$\{([A-Z0-9_]+)\}/g, (_, k) => consts.get(k) ?? "");
      raw = raw.replace(/^\*/, "");
      if (!raw.startsWith("/api/v1/")) continue;
      routes.add(`${m[1]} ${raw.replace(/:([a-zA-Z0-9_]+)/g, "{$1}")}`);
    }
  }
  return routes;
}

/** Mock routes that no `src/contracts/registry/` entry describes, sorted. */
export function findUnregisteredMockRoutes(doc, rootDir = DEFAULT_ROOT) {
  return [...extractMockRoutes(rootDir)]
    .filter((route) => {
      const [method, routePath] = route.split(" ");
      return !doc.paths[routePath]?.[method];
    })
    .sort();
}

export async function checkOpenApi({
  rootDir = DEFAULT_ROOT,
  outputPath = DEFAULT_OUTPUT_REL,
} = {}) {
  const loaded = await loadContractsAndRegistry(rootDir);
  const doc = buildOpenApiDocument(loaded.endpoints, loaded);
  const unregistered = findUnregisteredMockRoutes(doc, rootDir);
  if (unregistered.length > 0) {
    return {
      ok: false,
      reason: `${unregistered.length} mock route(s) missing from src/contracts/registry/:\n${unregistered
        .map((route) => `    ${route}`)
        .join("\n")}\n  Register them there, then run \`pnpm spec:openapi\`.`,
    };
  }
  const expected = serializeOpenApiDocument(doc);
  const fullPath = path.isAbsolute(outputPath) ? outputPath : path.join(rootDir, outputPath);

  if (!fs.existsSync(fullPath)) {
    return {
      ok: false,
      reason: `Missing OpenAPI spec at ${outputPath}. Run \`pnpm spec:openapi\` to generate it.`,
    };
  }
  const actual = fs.readFileSync(fullPath, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (actual !== expected) {
    return {
      ok: false,
      reason: `${outputPath} is out of date with src/contracts/. Run \`pnpm spec:openapi\` to regenerate it.`,
    };
  }
  return {
    ok: true,
    endpointCount: loaded.endpoints.length,
    schemaCount: Object.keys(doc.components.schemas).length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const isCheck = process.argv.includes("--check");
  if (isCheck) {
    const result = await checkOpenApi();
    if (!result.ok) {
      console.error(`✗ ${result.reason}`);
      process.exit(1);
    }
    console.log(
      `✓ ${DEFAULT_OUTPUT_REL} is up to date (${result.endpointCount} endpoints, ${result.schemaCount} schemas)`,
    );
  } else {
    const result = await generateOpenApi();
    console.log(
      `✓ wrote ${DEFAULT_OUTPUT_REL} (${result.endpointCount} endpoints, ${result.schemaCount} schemas)`,
    );
  }
}
