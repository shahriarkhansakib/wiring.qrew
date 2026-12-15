// Tests for `qrew-terms/no-legacy-terms` against real eslint.config.mjs.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { findDomainTerms, findLegacyTerms } from "./eslint-ui-terms.mjs";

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

const DOMAIN_RULE = "qrew-terms/no-hardcoded-domain-terms";

async function lintDomain(code, relativeFilePath) {
  const [result] = await eslint.lintText(code, {
    filePath: path.join(REPO_ROOT, relativeFilePath),
  });
  return result.messages.filter((m) => m.ruleId === DOMAIN_RULE);
}

describe("qrew-terms/no-hardcoded-domain-terms eslint rule", () => {
  describe("happy paths", () => {
    it("allows copy built from the terms helper", async () => {
      const code = [
        'import { useTerms } from "@/lib/terms";',
        "export function Demo({ n }: { n: number }) {",
        "  const t = useTerms();",
        "  return <p title={`${t.Office} settings`}>{t.Tenants} directory ({n})</p>;",
        "}",
        "",
      ].join("\n");
      expect(await lintDomain(code, "src/features/demo/DemoView.tsx")).toEqual([]);
    });

    it("allows keys, classes, paths, imports and allowlisted phrases", async () => {
      const code = [
        'import { x } from "@/features/office/office-card";',
        'const PERMISSION = "office.commerce.order.read";',
        'type Scope = "tenant" | "office";',
        "export function Demo({ scope }: { scope: Scope }) {",
        '  const isOffice = scope === "office";',
        '  const href = "/tenant/offices";',
        "  return (",
        '    <a className="office-card" data-testid="tenant-row" href={href}>',
        "      Connect Microsoft Office or Office 365 {String(isOffice && Boolean(x))}",
        "    </a>",
        "  );",
        "}",
        "",
      ].join("\n");
      expect(await lintDomain(code, "src/components/demo/Demo.tsx")).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("matches whole words in any case and ignores substrings", () => {
      expect(findDomainTerms("Office settings")).toEqual(["Office"]);
      expect(findDomainTerms("all TENANTS and members")).toEqual(["TENANTS", "members"]);
      expect(findDomainTerms("officer, membership, tenancy and microsoft office")).toEqual([]);
      expect(findDomainTerms("")).toEqual([]);
      expect(findDomainTerms("tenant")).toEqual([]);
      expect(findDomainTerms("OFFICE")).toEqual([]);
      expect(findDomainTerms("needs the platform:tenants:read permission")).toEqual([]);
      expect(findDomainTerms("needs the office.workspace.read permission")).toEqual([]);
      expect(findDomainTerms("Note: tenant access")).toEqual(["tenant"]);
      expect(findDomainTerms("Members:")).toEqual(["Members"]);
      expect(findDomainTerms("Offices.")).toEqual(["Offices"]);
      expect(findDomainTerms("Office-scoped")).toEqual(["Office"]);
      expect(findDomainTerms("Custom Domain & Tenant White-labeling")).toEqual([]);
      expect(findDomainTerms("Tenant")).toEqual(["Tenant"]);
      expect(findDomainTerms("office-config")).toEqual([]);
      expect(findDomainTerms("member-toggle-task")).toEqual([]);
    });

    it("ignores test files and the component gallery", async () => {
      const code = "export const label = 'Open Office';\n";
      expect(await lintDomain(code, "src/features/demo/__tests__/demo.test.tsx")).toEqual([]);
      expect(await lintDomain(code, "src/features/ui-components/Sample.tsx")).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("flags hard-coded tenant, office and member copy", async () => {
      const cases = [
        {
          file: "src/features/demo/A.tsx",
          code: 'export const COPY = { label: "Office settings" };\n',
        },
        {
          file: "src/features/demo/B.tsx",
          code: "export function B() {\n  return <h1>Tenant</h1>;\n}\n",
        },
        {
          file: "src/components/demo/C.tsx",
          code: "export function label(x: string) {\n  return `${x} offices`;\n}\n",
        },
        {
          file: "src/features/demo/D.tsx",
          code: 'export function D() {\n  return <input aria-label="Add member" />;\n}\n',
        },
      ];
      for (const sample of cases) {
        const msgs = await lintDomain(sample.code, sample.file);
        expect(msgs.length, sample.file).toBeGreaterThan(0);
        expect(msgs[0].message).toContain("@/lib/terms");
      }
    });

    it("cannot be suppressed with inline eslint-disable comments", async () => {
      const code = [
        "/* eslint-disable qrew-terms/no-hardcoded-domain-terms */",
        "export function Bypass() {",
        "  return <p>Open Office</p>;",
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
