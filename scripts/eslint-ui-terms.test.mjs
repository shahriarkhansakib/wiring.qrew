// Tests for `qrew-terms/no-legacy-terms` against real eslint.config.mjs.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { findLegacyTerms } from "./eslint-ui-terms.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = path.join(REPO_ROOT, "eslint.config.mjs");

const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfigFile: CONFIG_PATH,
  ignore: false,
});

const RULE = "qrew-terms/no-legacy-terms";

async function lintRule(code, relativeFilePath) {
  const [result] = await eslint.lintText(code, {
    filePath: path.join(REPO_ROOT, relativeFilePath),
  });
  return result.messages.filter((m) => m.ruleId === RULE);
}

describe("qrew-terms/no-legacy-terms eslint rule", () => {
  describe("happy paths", () => {
    it("allows UI strings written with Tenant and Office or the terms helper", async () => {
      const code = [
        'import { useTerms } from "@/lib/terms";',
        "export function Demo() {",
        "  const t = useTerms();",
        "  return <p title={`Manage ${t.office}`}>{t.Tenants} directory</p>;",
        "}",
        "",
      ].join("\n");
      expect(await lintRule(code, "src/features/demo/DemoView.tsx")).toEqual([]);
    });

    it("allows allowlisted real product words such as storefront and store pickup", async () => {
      const code = [
        "export function CommerceCopy() {",
        "  return (",
        '    <section aria-label="Online Storefront Settings">',
        "      <p>Launch your storefront and offer Store pickup at checkout.</p>",
        "    </section>",
        "  );",
        "}",
        "",
      ].join("\n");
      expect(await lintRule(code, "src/features/demo/CommerceCopy.tsx")).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("ignores imports, CSS classes, TypeScript types, and test files", async () => {
      const featureCode = [
        'import { DEFAULT_DATA } from "@/lib/store-defaults";',
        'type Mode = "store" | "shop";',
        "export function Technical(mode: Mode) {",
        '  const isLegacy = mode === "store";',
        '  return <div className="old-store-card" data-testid="shop-wrapper">{String(Boolean(DEFAULT_DATA) && isLegacy)}</div>;',
        "}",
        "",
      ].join("\n");
      expect(await lintRule(featureCode, "src/components/demo/Technical.tsx")).toEqual([]);

      const testCode = "export const label = 'Open Shop';\n";
      expect(await lintRule(testCode, "src/features/demo/__tests__/demo.test.tsx")).toEqual([]);
    });

    it("ignores non-word substrings like workshop and respects empty input", () => {
      expect(findLegacyTerms("")).toEqual([]);
      expect(findLegacyTerms("Attend the training workshop")).toEqual([]);
      expect(findLegacyTerms("Available on the App Store and storefronts")).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("flags hard-coded shop and store words in features and components UI strings", async () => {
      const cases = [
        {
          file: "src/features/demo/LegacyShop.tsx",
          code: "export function LegacyShop() {\n  return <p>Manage your shop settings</p>;\n}\n",
        },
        {
          file: "src/components/demo/LegacyStore.tsx",
          code: 'export const COPY = { label: "Open Store Admin" };\n',
        },
        {
          file: "src/features/demo/TemplateShop.tsx",
          code: "export function label(n: number) {\n  return `${n} Shops`;\n}\n",
        },
      ];

      for (const sample of cases) {
        const msgs = await lintRule(sample.code, sample.file);
        expect(msgs.length, sample.file).toBeGreaterThan(0);
        expect(msgs[0].message).toContain("@/lib/terms");
      }
    });

    it("cannot be suppressed with inline eslint-disable comments", async () => {
      const code = [
        "/* eslint-disable qrew-terms/no-legacy-terms */",
        "export function Bypass() {",
        "  return <p>Open Shop</p>;",
        "}",
        "",
      ].join("\n");
      const [result] = await eslint.lintText(code, {
        filePath: path.join(REPO_ROOT, "src/features/demo/Bypass.tsx"),
      });
      const ruleIds = result.messages.map((m) => m.ruleId);
      expect(ruleIds).toContain("@eslint-community/eslint-comments/no-restricted-disable");
    });
  });
});
