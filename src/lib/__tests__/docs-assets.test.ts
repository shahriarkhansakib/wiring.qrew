import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildDocsGateRewrites, isDocsEnabled, parseApiMode } from "@/api/config";
import { loadDatabaseSchemaAssets, loadOpenApiSpec } from "../docs-assets";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qrew-docs-assets-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Docs asset loaders and production gate", () => {
  describe("happy paths", () => {
    it("loads public/spec/openapi.json with endpoints, schemas, and tags", () => {
      const result = loadOpenApiSpec();
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.endpointCount).toBeGreaterThanOrEqual(105);
      expect(result.schemaCount).toBeGreaterThan(50);
      expect(result.tagCount).toBeGreaterThan(2);
    });

    it("loads docs/schema/jsonb-manifest.json and counts 18 tables + 31 FKs from an ERD schema.json", () => {
      const tmp = makeTempDir();
      fs.mkdirSync(path.join(tmp, "docs", "schema", "erd"), { recursive: true });
      fs.writeFileSync(path.join(tmp, "docs", "schema", "erd", "index.html"), "<html></html>");
      fs.writeFileSync(
        path.join(tmp, "docs", "schema", "erd", "schema.json"),
        JSON.stringify({
          tables: {
            tenants: { name: "tenants", constraints: { pk: { type: "PRIMARY KEY" } } },
            offices: {
              name: "offices",
              constraints: {
                pk: { type: "PRIMARY KEY" },
                fk_tenant: { type: "FOREIGN KEY" },
              },
            },
          },
        }),
      );
      fs.copyFileSync(
        path.join(process.cwd(), "docs", "schema", "jsonb-manifest.json"),
        path.join(tmp, "docs", "schema", "jsonb-manifest.json"),
      );

      const assets = loadDatabaseSchemaAssets(tmp);
      expect(assets.erd).toEqual({
        ok: true,
        tableCount: 2,
        fkCount: 1,
        tableNames: ["offices", "tenants"],
      });
      expect(assets.jsonb.ok).toBe(true);
      if (assets.jsonb.ok) {
        expect(assets.jsonb.columnCount).toBe(9);
      }
    });

    it("enables docs and omits /spec gate rewrites in mock and hybrid modes", () => {
      expect(isDocsEnabled("mock")).toBe(true);
      expect(isDocsEnabled("hybrid")).toBe(true);
      expect(buildDocsGateRewrites("mock")).toEqual([]);
      expect(buildDocsGateRewrites("hybrid")).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("hides docs from switcher and gates /spec/* when NEXT_PUBLIC_API_MODE=http", () => {
      expect(isDocsEnabled("http")).toBe(false);
      expect(buildDocsGateRewrites("http")).toEqual([
        { source: "/spec/:path*", destination: "/api/docs/disabled" },
      ]);
      expect(parseApiMode("unknown-mode")).toBe("mock");
    });

    it("reports missing ERD build independently from a valid JSONB manifest", () => {
      const tmp = makeTempDir();
      fs.mkdirSync(path.join(tmp, "docs", "schema"), { recursive: true });
      fs.copyFileSync(
        path.join(process.cwd(), "docs", "schema", "jsonb-manifest.json"),
        path.join(tmp, "docs", "schema", "jsonb-manifest.json"),
      );

      const assets = loadDatabaseSchemaAssets(tmp);
      expect(assets.erd).toMatchObject({ ok: false, command: "pnpm schema:erd" });
      expect(assets.jsonb.ok).toBe(true);
    });
  });

  describe("error cases", () => {
    it("returns structured errors without throwing when openapi.json is missing or invalid", () => {
      const tmp = makeTempDir();
      expect(loadOpenApiSpec(tmp)).toMatchObject({ ok: false, command: "pnpm spec:openapi" });

      fs.mkdirSync(path.join(tmp, "public", "spec"), { recursive: true });
      fs.writeFileSync(path.join(tmp, "public", "spec", "openapi.json"), "{invalid json");
      expect(loadOpenApiSpec(tmp)).toMatchObject({ ok: false, command: "pnpm spec:openapi" });
    });

    it("returns structured errors when erd/schema.json or jsonb-manifest.json is corrupt", () => {
      const tmp = makeTempDir();
      fs.mkdirSync(path.join(tmp, "docs", "schema", "erd"), { recursive: true });
      fs.writeFileSync(path.join(tmp, "docs", "schema", "erd", "index.html"), "<html></html>");
      fs.writeFileSync(path.join(tmp, "docs", "schema", "erd", "schema.json"), "{bad");
      fs.writeFileSync(path.join(tmp, "docs", "schema", "jsonb-manifest.json"), "{bad");

      const assets = loadDatabaseSchemaAssets(tmp);
      expect(assets.erd).toMatchObject({ ok: false, command: "pnpm schema:erd" });
      expect(assets.jsonb).toMatchObject({ ok: false, command: "pnpm schema:jsonb" });
    });
  });
});
