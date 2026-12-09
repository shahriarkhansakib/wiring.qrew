// Tests for the `qrew/import-boundaries` rule, run through the real eslint.config.mjs.
// Uses Vitest globals (describe, it, expect).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RULE = "qrew/import-boundaries";
const DISABLE_RULE = "@eslint-community/eslint-comments/no-restricted-disable";

const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfigFile: path.join(REPO_ROOT, "eslint.config.mjs"),
  ignore: false,
});

/** Messages from the boundary rule and from the rule that protects it from disable comments. */
async function lint(code, file) {
  const [result] = await eslint.lintText(`${code}\n`, { filePath: path.join(REPO_ROOT, file) });
  return result.messages.filter((m) => m.ruleId === RULE || m.ruleId === DISABLE_RULE);
}

const VIEW = "src/features/demo/DemoView.tsx";
const NESTED = "src/features/demo/components/Part.tsx";

describe("import boundaries", () => {
  describe("happy paths", () => {
    it("allows a feature's own files, shared folders and packages", async () => {
      const code = [
        'export { a } from "./helpers";',
        'export { b } from "@/features/demo/lib/b";',
        'export { Button } from "@/components/ui";',
        'export { c } from "@/lib/routes";',
        'export { useState } from "react";',
      ].join("\n");
      expect(await lint(code, VIEW)).toEqual([]);
    });

    it("allows another feature's public index", async () => {
      const code = [
        'export { a } from "@/features/other";',
        'export { b } from "@/features/other/index";',
        'export { c } from "../other";',
      ].join("\n");
      expect(await lint(code, VIEW)).toEqual([]);
    });

    it("allows a data domain module importing within its domain, shared context, or types barrel", async () => {
      const code = [
        'export { getOfficesByTenant } from "./offices";',
        'export type { StoreContext } from "../context";',
        'export type { Tenant } from "../../types";',
      ].join("\n");
      expect(await lint(code, "src/lib/store/tenancy/tenants.ts")).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("allows a relative import that climbs within the same feature", async () => {
      expect(await lint('export { a } from "../lib/a";', NESTED)).toEqual([]);
    });

    it("allows app routes and shell components to import feature views", async () => {
      const code = 'export { a } from "@/features/other/OtherView";';
      expect(await lint(code, "src/app/demo/page.tsx")).toEqual([]);
      expect(await lint(code, "src/components/shell/Demo.tsx")).toEqual([]);
    });

    it("sees relative paths, dynamic imports and import() types", async () => {
      expect(await lint('export { a } from "../../other/Internal";', NESTED)).toHaveLength(1);
      expect(await lint('export const a = () => import("@/features/other/X");', VIEW)).toHaveLength(
        1,
      );
      expect(await lint('export type A = import("@/features/other/X").A;', VIEW)).toHaveLength(1);
    });
  });

  describe("error cases", () => {
    it.each([
      ["a feature reaching into another", VIEW, "@/features/other/Internal"],
      ["a look-alike feature name", "src/features/office/A.tsx", "@/features/office-config/B"],
      ["a feature importing the mock backend", VIEW, "@/mocks/db"],
      ["src/lib importing a feature", "src/lib/demo.ts", "@/features/demo"],
      ["src/lib importing a component", "src/lib/demo.ts", "../components/ui/button"],
      ["a primitive importing a feature", "src/components/ui/demo.tsx", "@/features/demo"],
      ["a store domain importing another store domain", "src/lib/store/billing.ts", "./tenancy/tenants"],
      ["a store sub-module importing another store domain", "src/lib/store/access/roles.ts", "../tenancy/users"],
      ["a store domain importing another domain's seed", "src/lib/store/billing.ts", "../seed/tenancy"],
      ["a seed domain importing another seed domain", "src/lib/seed/billing.ts", "./tenancy"],
      ["a types domain importing another types domain", "src/lib/types/billing.ts", "./tenancy"],
    ])("fails %s", async (_name, file, source) => {
      const messages = await lint(`export * from "${source}";`, file);
      expect(messages.map((m) => m.ruleId)).toEqual([RULE]);
    });

    it.each([
      [VIEW, "@/features/other/Internal"],
      ["src/lib/demo.ts", "@/features/demo"],
      ["src/components/ui/demo.tsx", "@/features/demo"],
    ])("cannot be silenced by a disable comment in %s", async (file, source) => {
      const named = await lint(
        `// eslint-disable-next-line ${RULE}\nexport * from "${source}";`,
        file,
      );
      expect(named.map((m) => m.ruleId)).toContain(DISABLE_RULE);
      const blanket = await lint(`/* eslint-disable */\nexport * from "${source}";`, file);
      expect(blanket.map((m) => m.ruleId)).toContain(DISABLE_RULE);
    });
  });
});
