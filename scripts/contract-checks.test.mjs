// Tests for scripts/check-contracts.mjs. Uses Vitest globals.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkContracts, writeFormulaManifest, writeQrew1Manifest } from "./check-contracts.mjs";

let tempDir;

function write(rel, content = "export {};\n") {
  const full = path.join(tempDir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

const check = () => checkContracts({ rootDir: tempDir });
const qrew1 = (name, text = "export const id = 1;\n") => write(`src/contracts/qrew1/${name}.ts`, text);
const formula = (name, text = "export const id = 1;\n") => write(`src/lib/formula/${name}.ts`, text);
const proposed = (text) => write("src/contracts/proposed/plans.ts", text);
const handler = (name, text = 'export const h = [http.get("*/api/v1/plans", () => ok())];\n') =>
  write(`src/mocks/handlers/${name}.ts`, text);

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "contract-checks-"));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("check-contracts", () => {
  describe("happy paths", () => {
    it("accepts a proposed contract that names its upstream issue", () => {
      proposed("// @upstream shahriarkhansakib/Qrew#10\nexport {};\n");
      expect(check()).toEqual([]);
    });

    it("accepts a handler with its contract test", () => {
      handler("plans");
      write("src/mocks/__tests__/plans.contract.test.ts");
      expect(check()).toEqual([]);
    });

    it("accepts src/contracts/qrew1/ when it matches the SHA-256 manifest", () => {
      qrew1("common");
      writeQrew1Manifest({ rootDir: tempDir });
      expect(check()).toEqual([]);
    });

    it("accepts src/lib/formula/ when it matches its own SHA-256 manifest", () => {
      formula("index");
      writeFormulaManifest({ rootDir: tempDir });
      expect(check()).toEqual([]);
    });

    it("passes on the repository itself", () => {
      expect(checkContracts()).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("accepts @upstream pending, in a line or a block comment, with CRLF", () => {
      for (const header of [
        "// @upstream pending\r\n",
        "/**\r\n * @upstream pending\r\n */\r\n",
        "/* @upstream pending */\r\n",
        "// PROPOSED ADDITION\r\n// @upstream pending\r\n",
      ]) {
        proposed(`${header}export {};\r\n`);
        expect(check(), header).toEqual([]);
      }
    });

    it("needs no test for the exempt handler files or a helper without routes", () => {
      for (const name of ["controls", "not-found", "index"]) handler(name);
      handler("shared", "// Used by the /api/v1 handlers.\nexport const pageSize = 25;\n");
      expect(check()).toEqual([]);
    });

    it("normalizes CRLF and BOM when hashing qrew1 files and passes after re-syncing", () => {
      qrew1("common", "export const a = 1;\n");
      writeQrew1Manifest({ rootDir: tempDir });
      qrew1("common", "\uFEFFexport const a = 1;\r\n");
      expect(check()).toEqual([]);

      qrew1("common", "export const a = 2;\n");
      expect(check()).toHaveLength(1);
      writeQrew1Manifest({ rootDir: tempDir });
      expect(check()).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("rejects the removed endpoint registry and OpenAPI spec", () => {
      write("src/contracts/registry/finances.ts");
      write("public/spec/openapi.json", "{}\n");
      expect(check()).toEqual([
        expect.stringContaining("public/spec was removed on purpose"),
        expect.stringContaining("src/contracts/registry was removed on purpose"),
      ]);
    });

    it("fails on a proposed contract with no @upstream header", () => {
      proposed("// PROPOSED ADDITION\nexport {};\n");
      expect(check()).toEqual([expect.stringContaining("src/contracts/proposed/plans.ts")]);
    });

    it("fails on a header after the code, or one that names no issue", () => {
      for (const text of [
        "export {};\n// @upstream pending\n",
        "// @upstream\nexport {};\n",
        "// @upstream qrew1#10\nexport {};\n",
        "// @upstream shahriarkhansakib/Qrew#N\nexport {};\n",
        "// @upstream shahriarkhansakib/qrew1#10\nexport {};\n",
      ]) {
        proposed(text);
        expect(check(), text).toHaveLength(1);
      }
    });

    it("fails on a handler without a contract test, also when its route comes from a constant", () => {
      handler("plans");
      handler("offices", "export const h = [http.post(`${BASE}/reset`, () => ok())];\n");
      write("src/mocks/__tests__/plans.test.ts");
      const problems = check();
      expect(problems).toHaveLength(2);
      expect(problems.join("\n")).toContain("src/mocks/__tests__/plans.contract.test.ts");
      expect(problems.join("\n")).toContain("src/mocks/__tests__/offices.contract.test.ts");
    });

    it("fails when a file in src/contracts/qrew1/ is modified without updating the manifest", () => {
      qrew1("common", "export const a = 1;\n");
      writeQrew1Manifest({ rootDir: tempDir });
      qrew1("common", "export const a = 2;\n");
      const problems = check();
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain("src/contracts/qrew1/common.ts");
      expect(problems[0]).toContain("src/contracts/AGENTS.md");
    });

    it("fails when a copied formula file is edited by hand, added or removed", () => {
      formula("index");
      expect(check()).toEqual([expect.stringContaining("src/lib/formula/manifest.json is missing")]);

      writeFormulaManifest({ rootDir: tempDir });
      formula("index", "export const id = 2;\n");
      expect(check()).toEqual([expect.stringContaining("src/lib/formula/index.ts SHA-256 does not match")]);

      formula("index");
      formula("extra");
      expect(check()).toEqual([expect.stringContaining("src/lib/formula/extra.ts is not recorded")]);

      fs.rmSync(path.join(tempDir, "src/lib/formula/extra.ts"));
      fs.rmSync(path.join(tempDir, "src/lib/formula/index.ts"));
      expect(check()).toEqual([expect.stringContaining("src/lib/formula/index.ts is listed")]);
    });

    it("fails on unlisted or deleted qrew1 files and missing or malformed manifest.json", () => {
      qrew1("common");
      expect(check()).toEqual([expect.stringContaining("manifest.json is missing")]);

      write("src/contracts/qrew1/manifest.json", "{ bad");
      expect(check()).toEqual([expect.stringContaining("not valid JSON")]);

      writeQrew1Manifest({ rootDir: tempDir });
      qrew1("extra");
      expect(check()).toEqual([expect.stringContaining("src/contracts/qrew1/extra.ts is not recorded")]);

      fs.rmSync(path.join(tempDir, "src/contracts/qrew1/extra.ts"));
      fs.rmSync(path.join(tempDir, "src/contracts/qrew1/common.ts"));
      expect(check()).toEqual([expect.stringContaining("src/contracts/qrew1/common.ts is listed")]);
    });
  });
});
