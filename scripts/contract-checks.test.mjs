// Tests for scripts/check-contracts.mjs. Uses Vitest globals.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkContracts } from "./check-contracts.mjs";

let tempDir;

function write(rel, content = "export {};\n") {
  const full = path.join(tempDir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

const check = () => checkContracts({ rootDir: tempDir });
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
      proposed("// @upstream shahriarkhansakib/qrew1#10\nexport {};\n");
      expect(check()).toEqual([]);
    });

    it("accepts a handler with its contract test", () => {
      handler("plans");
      write("src/mocks/__tests__/plans.contract.test.ts");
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
  });

  describe("error cases", () => {
    it("fails on a proposed contract with no @upstream header", () => {
      proposed("// PROPOSED ADDITION\nexport {};\n");
      expect(check()).toEqual([expect.stringContaining("src/contracts/proposed/plans.ts")]);
    });

    it("fails on a header after the code, or one that names no issue", () => {
      for (const text of [
        "export {};\n// @upstream pending\n",
        "// @upstream\nexport {};\n",
        "// @upstream qrew1#10\nexport {};\n",
        "// @upstream shahriarkhansakib/qrew1#N\nexport {};\n",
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
  });
});
