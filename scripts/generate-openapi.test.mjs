// Tests for scripts/generate-openapi.mjs. Uses Vitest globals.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import {
  buildOpenApiDocument,
  checkOpenApi,
  DEFAULT_OUTPUT_REL,
  generateOpenApi,
  loadContractsAndRegistry,
  serializeOpenApiDocument,
  toSchemaObject,
} from "./generate-openapi.mjs";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

const EXPECTED_DOMAINS = [
  "auth",
  "account-hub",
  "landing",
  "platform-tenants",
  "subscription-plans",
  "permission-catalog",
  "platform-access",
  "platform-settings",
  "theme-packages",
  "profile",
  "office-settings",
  "office-config",
  "office-files",
  "office-financials",
  "office-records",
  "office-ecommerce",
  "workflows",
  "member",
  "tenant-roles",
  "tenant-settings",
  "office-roles",
];

function extractMockRoutes(rootDir) {
  const handlerFiles = [
    ...fs
      .readdirSync(path.join(rootDir, "src/mocks/handlers"))
      .filter((f) => f.endsWith(".ts") && !["controls.ts", "index.ts", "not-found.ts"].includes(f))
      .map((f) => path.join(rootDir, "src/mocks/handlers", f)),
    path.join(rootDir, "src/mocks/office-ecommerce-crm-handlers.ts"),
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
      const method = m[1].toLowerCase();
      let raw = m[2] ?? m[3] ?? consts.get(m[4]) ?? "";
      raw = raw.replace(/\$\{([A-Z0-9_]+)\}/g, (_, k) => consts.get(k) ?? "");
      raw = raw.replace(/^\*/, "");
      if (!raw.startsWith("/api/v1/")) continue;
      const openApiPath = raw.replace(/:([a-zA-Z0-9_]+)/g, "{$1}");
      routes.add(`${method} ${openApiPath}`);
    }
  }
  return routes;
}

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "openapi-spec-"));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("generate-openapi", () => {
  describe("happy paths", () => {
    it("generates a valid OpenAPI 3.1.0 document covering all contract domains and tags", async () => {
      const loaded = await loadContractsAndRegistry(REPO_ROOT);
      const doc = buildOpenApiDocument(loaded.endpoints, loaded);

      expect(doc.openapi).toBe("3.1.0");
      expect(doc.jsonSchemaDialect).toBe("https://json-schema.org/draft/2020-12/schema");
      expect(doc.components.schemas.ApiError).toBeDefined();
      expect(doc.components.schemas.ApiErrorDetail).toBeDefined();

      const tagNames = new Set(doc.tags.map((t) => t.name));
      expect(tagNames.has("qrew1")).toBe(true);
      expect(tagNames.has("proposed")).toBe(true);
      for (const domain of EXPECTED_DOMAINS) {
        expect(tagNames.has(domain)).toBe(true);
      }

      for (const [routePath, methods] of Object.entries(doc.paths)) {
        for (const [method, op] of Object.entries(methods)) {
          expect(op.operationId, `${method} ${routePath}`).toBeTruthy();
          expect(op["x-qrew-source"]).toMatch(/^(qrew1|proposed)$/);
          expect(op["x-qrew-permission"]).toBeTruthy();
          expect(op.tags).toContain(op["x-qrew-source"]);
          const errorEntries = Object.entries(op.responses).filter(([code]) => Number(code) >= 400);
          expect(errorEntries.length, `${method} ${routePath} should declare error responses`).toBeGreaterThan(0);
          for (const [, errResp] of errorEntries) {
            expect(errResp.content["application/json"].schema).toEqual({
              $ref: "#/components/schemas/ApiError",
            });
          }
        }
      }
    });

    it("covers every /api/v1 route defined in src/mocks handlers", async () => {
      const loaded = await loadContractsAndRegistry(REPO_ROOT);
      const doc = buildOpenApiDocument(loaded.endpoints, loaded);

      const docRoutes = new Set();
      for (const [routePath, methods] of Object.entries(doc.paths)) {
        for (const method of Object.keys(methods)) {
          docRoutes.add(`${method} ${routePath}`);
        }
      }

      const mockRoutes = extractMockRoutes(REPO_ROOT);
      expect(mockRoutes.size).toBeGreaterThan(100);
      for (const route of mockRoutes) {
        expect(docRoutes.has(route), `Missing route in OpenAPI registry: ${route}`).toBe(true);
      }
    });

    it("produces byte-identical output across repeated runs and passes checkOpenApi", async () => {
      const first = await generateOpenApi({
        rootDir: REPO_ROOT,
        outputPath: path.join(tempDir, "openapi.json"),
      });
      const second = await generateOpenApi({
        rootDir: REPO_ROOT,
        outputPath: path.join(tempDir, "openapi-2.json"),
      });

      expect(first.json).toBe(second.json);
      expect(serializeOpenApiDocument(first.doc)).toBe(first.json);

      const checkResult = await checkOpenApi({
        rootDir: REPO_ROOT,
        outputPath: DEFAULT_OUTPUT_REL,
      });
      expect(checkResult.ok).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("emits 204 responses with no content when schema is null", () => {
      const doc = buildOpenApiDocument([
        {
          method: "delete",
          path: "/api/v1/items/{itemId}",
          operationId: "deleteItem",
          domain: "items",
          source: "proposed",
          summary: "Delete an item",
          permission: "items:delete",
          params: z.object({ itemId: z.string().uuid() }).strict(),
          response: { status: 204, schema: null, description: "Deleted" },
          errors: [{ status: 404, codes: ["ITEM_NOT_FOUND"] }],
        },
      ]);

      const resp204 = doc.paths["/api/v1/items/{itemId}"].delete.responses["204"];
      expect(resp204).toEqual({ description: "Deleted" });
      expect(resp204.content).toBeUndefined();
    });

    it("preserves nullable fields, unions, and .strict() additionalProperties: false", () => {
      const BodySchema = z
        .object({
          label: z.string().nullable(),
          value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
          event: z.union([
            z.object({ kind: z.literal("a"), count: z.number() }).strict(),
            z.object({ kind: z.literal("b"), tag: z.string() }).strict(),
          ]),
        })
        .strict();

      const jsonSchema = toSchemaObject(BodySchema, { io: "input" });
      expect(jsonSchema.$schema).toBeUndefined();
      expect(jsonSchema.additionalProperties).toBe(false);
      expect(jsonSchema.properties.label).toEqual({ type: ["string", "null"] });
      expect(jsonSchema.properties.value).toEqual({
        type: ["string", "number", "boolean", "null"],
      });
      expect(jsonSchema.properties.event.anyOf).toHaveLength(2);
    });

    it("supports binary octet-stream upload and download endpoints", () => {
      const doc = buildOpenApiDocument([
        {
          method: "put",
          path: "/api/v1/media/{mediaId}",
          operationId: "uploadMedia",
          domain: "media",
          source: "proposed",
          summary: "Upload binary media",
          permission: "media:write",
          params: z.object({ mediaId: z.string() }),
          bodyContentType: "application/octet-stream",
          response: { status: 204, schema: null },
          errors: [{ status: 404 }],
        },
        {
          method: "get",
          path: "/api/v1/media/{mediaId}",
          operationId: "downloadMedia",
          domain: "media",
          source: "proposed",
          summary: "Download binary media",
          permission: "media:read",
          params: z.object({ mediaId: z.string() }),
          response: { status: 200, schema: null, contentType: "application/octet-stream" },
          errors: [{ status: 404 }],
        },
      ]);

      expect(
        doc.paths["/api/v1/media/{mediaId}"].put.requestBody.content["application/octet-stream"].schema,
      ).toEqual({ type: "string", format: "binary" });
      expect(
        doc.paths["/api/v1/media/{mediaId}"].get.responses["200"].content["application/octet-stream"].schema,
      ).toEqual({ type: "string", format: "binary" });
    });

    it("marks defaulted query params as optional and disambiguates differing input/output schemas", () => {
      const SharedSchema = z.object({
        page: z.coerce.number().int().min(1).default(1),
        search: z.string(),
      });
      const namedSchemas = new Map([[SharedSchema, "Shared"]]);

      const doc = buildOpenApiDocument(
        [
          {
            method: "post",
            path: "/api/v1/shared",
            operationId: "postShared",
            domain: "shared",
            source: "proposed",
            summary: "Shared input and output",
            permission: "public",
            query: SharedSchema,
            body: SharedSchema,
            response: { status: 200, schema: SharedSchema },
            errors: [],
          },
        ],
        { namedSchemas },
      );

      const op = doc.paths["/api/v1/shared"].post;
      const pageParam = op.parameters.find((p) => p.name === "page");
      const searchParam = op.parameters.find((p) => p.name === "search");
      expect(pageParam.required).toBe(false);
      expect(searchParam.required).toBe(true);
      expect(op.requestBody.content["application/json"].schema).toEqual({
        $ref: "#/components/schemas/SharedInput",
      });
      expect(op.responses["200"].content["application/json"].schema).toEqual({
        $ref: "#/components/schemas/Shared",
      });
      expect(doc.components.schemas.SharedInput).toBeDefined();
      expect(doc.components.schemas.Shared).toBeDefined();
    });
  });

  describe("error cases", () => {
    it("fails on duplicate (method, path) registrations", () => {
      const ep = {
        method: "get",
        path: "/api/v1/ping",
        operationId: "pingOne",
        domain: "health",
        source: "qrew1",
        summary: "Ping",
        permission: "public",
        response: { status: 200, schema: z.object({ ok: z.boolean() }) },
        errors: [],
      };
      expect(() =>
        buildOpenApiDocument([ep, { ...ep, operationId: "pingTwo" }]),
      ).toThrow(/Duplicate endpoint registration: GET \/api\/v1\/ping/);
    });

    it("fails on duplicate operationId", () => {
      expect(() =>
        buildOpenApiDocument([
          {
            method: "get",
            path: "/api/v1/a",
            operationId: "sameOp",
            domain: "test",
            source: "proposed",
            summary: "A",
            permission: "public",
            response: { status: 200, schema: z.object({ a: z.string() }) },
            errors: [],
          },
          {
            method: "get",
            path: "/api/v1/b",
            operationId: "sameOp",
            domain: "test",
            source: "proposed",
            summary: "B",
            permission: "public",
            response: { status: 200, schema: z.object({ b: z.string() }) },
            errors: [],
          },
        ]),
      ).toThrow(/Duplicate operationId "sameOp"/);
    });

    it("fails when a non-204 JSON endpoint has no response schema", () => {
      expect(() =>
        buildOpenApiDocument([
          {
            method: "get",
            path: "/api/v1/missing-schema",
            operationId: "missingSchema",
            domain: "test",
            source: "proposed",
            summary: "Missing",
            permission: "public",
            response: { status: 200, schema: null },
            errors: [],
          },
        ]),
      ).toThrow(/missing a Zod response schema/);
    });

    it("fails when path placeholders do not match params schema keys", () => {
      expect(() =>
        buildOpenApiDocument([
          {
            method: "get",
            path: "/api/v1/tenants/{tenantId}",
            operationId: "getTenant",
            domain: "test",
            source: "proposed",
            summary: "Get tenant",
            permission: "public",
            params: z.object({ wrongId: z.string() }),
            response: { status: 200, schema: z.object({ id: z.string() }) },
            errors: [],
          },
        ]),
      ).toThrow(/missing param "tenantId"/);
    });

    it("fails checkOpenApi when the spec file is missing or stale", async () => {
      const missingPath = path.join(tempDir, "missing.json");
      const missingRes = await checkOpenApi({ rootDir: REPO_ROOT, outputPath: missingPath });
      expect(missingRes.ok).toBe(false);
      expect(missingRes.reason).toMatch(/Missing OpenAPI spec/);

      fs.writeFileSync(missingPath, "{}\n", "utf8");
      const staleRes = await checkOpenApi({ rootDir: REPO_ROOT, outputPath: missingPath });
      expect(staleRes.ok).toBe(false);
      expect(staleRes.reason).toMatch(/out of date/);
    });
  });
});
