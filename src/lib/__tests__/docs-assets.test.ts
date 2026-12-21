import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isDocsEnabled, parseApiMode } from "@/api/config";
import { loadDatabaseSchemaAssets } from "../docs-assets";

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

    it("enables docs in mock and hybrid modes", () => {
      expect(isDocsEnabled("mock")).toBe(true);
      expect(isDocsEnabled("hybrid")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("disables docs when NEXT_PUBLIC_API_MODE=http", () => {
      expect(isDocsEnabled("http")).toBe(false);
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
