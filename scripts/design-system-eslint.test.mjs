// Tests for ESLint design-system rules in eslint.config.mjs.
// Uses ESLint's Node API against the real flat config and tests bulk suppression pruning.
// Uses Vitest globals (describe, it, expect, beforeEach, afterEach).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { findInlineConfigBypasses } from "./check-eslint-inline-config.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = path.join(REPO_ROOT, "eslint.config.mjs");
const ESLINT_BIN = path.join(REPO_ROOT, "node_modules/eslint/bin/eslint.js");

const eslint = new ESLint({
  cwd: REPO_ROOT,
  overrideConfigFile: CONFIG_PATH,
  ignore: false,
});

async function lintText(code, relativeFilePath) {
  const [result] = await eslint.lintText(code, {
    filePath: path.join(REPO_ROOT, relativeFilePath),
  });
  return result.messages;
}

async function lintImport(statement, relativeFilePath) {
  const messages = await lintText(`${statement}\n`, relativeFilePath);
  return messages.filter((m) => m.ruleId === "no-restricted-imports");
}

const STORE_HOOK_IMPORT =
  'export { useQrewStore } from "@/components/providers/StoreProvider";';
const DATA_STORE_IMPORT = 'export { slugifyTenantName } from "@/lib/data-store";';
const SEED_DATA_IMPORT = 'export { DEFAULT_DATA } from "@/lib/seed-data";';

describe("design-system eslint rules", () => {
  describe("happy paths", () => {
    it("allows @/components/ui primitives in features", async () => {
      const messages = await lintText(
        [
          'import { Button } from "@/components/ui";',
          "export function Demo() {",
          "  return <Button>Save</Button>;",
          "}",
          "",
        ].join("\n"),
        "src/features/demo/DemoView.tsx",
      );
      expect(messages).toEqual([]);
    });

    it("allows style props that only set CSS custom properties", async () => {
      const messages = await lintText(
        [
          "export function Progress() {",
          '  return <div style={{ "--local-progress": "40%" }} />;',
          "}",
          "",
        ].join("\n"),
        "src/features/demo/Progress.tsx",
      );
      expect(messages).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("allows non-colour hash strings such as anchor IDs", async () => {
      const messages = await lintText(
        [
          "export function AnchorLink() {",
          '  return <a href="#section-2">Jump</a>;',
          "}",
          "",
        ].join("\n"),
        "src/features/demo/AnchorLink.tsx",
      );
      expect(messages).toEqual([]);
    });

    it("exempts src/components/ui/** and src/theme/** from the UI syntax rules", async () => {
      const uiMessages = await lintText(
        [
          "export function RawPrimitive() {",
          '  const fallback = "#2563EB";',
          "  return <button style={{ padding: 12 }} data-c={fallback}>OK</button>;",
          "}",
          "",
        ].join("\n"),
        "src/components/ui/raw-test.tsx",
      );
      expect(uiMessages.filter((m) => m.ruleId === "no-restricted-syntax")).toEqual([]);

      const themeMessages = await lintText(
        ['export const BRAND_COLOR = "#2563EB";', ""].join("\n"),
        "src/theme/test-color.ts",
      );
      expect(themeMessages.filter((m) => m.ruleId === "no-restricted-syntax")).toEqual([]);
    });

    it("exempts src/lib/** and **/__tests__/** from the hex-colour literal rule", async () => {
      const libMessages = await lintText(
        ['export const WORKSPACE_BLUE = "#2563EB";', ""].join("\n"),
        "src/lib/theme-config.ts",
      );
      expect(libMessages.filter((m) => m.ruleId === "no-restricted-syntax")).toEqual([]);

      const testMessages = await lintText(
        ['export const SAMPLE_HEX = "#7C3AED";', ""].join("\n"),
        "src/features/demo/__tests__/demo.test.ts",
      );
      expect(testMessages.filter((m) => m.ruleId === "no-restricted-syntax")).toEqual([]);
    });

    it("keeps legitimate @next/next/no-img-element disables working", async () => {
      const messages = await lintText(
        [
          "export function Logo() {",
          "  // eslint-disable-next-line @next/next/no-img-element",
          '  return <img src="/logo.png" alt="Qrew" />;',
          "}",
          "",
        ].join("\n"),
        "src/features/demo/Logo.tsx",
      );
      expect(messages).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("fails on raw HTML form controls in src/features/** with primitive guidance", async () => {
      const messages = await lintText(
        [
          "export function DemoForm() {",
          '  return <input type="text" aria-label="Name" />;',
          "}",
          "",
        ].join("\n"),
        "src/features/demo/DemoForm.tsx",
      );
      expect(messages.some((m) => m.ruleId === "no-restricted-syntax")).toBe(true);
      expect(messages.some((m) => m.message.includes("@/components/ui"))).toBe(true);
    });

    it("enforces rules across src/components/shell/** as well (amendment #3)", async () => {
      const messages = await lintText(
        [
          "export function ShellControl() {",
          '  return <button type="button">Menu</button>;',
          "}",
          "",
        ].join("\n"),
        "src/components/shell/ShellControl.tsx",
      );
      expect(messages.some((m) => m.ruleId === "no-restricted-syntax")).toBe(true);
    });

    it("fails on non-custom-property inline style props and counts each style attribute once", async () => {
      const multiKeyMessages = await lintText(
        [
          "export function Box() {",
          '  return <div style={{ display: "flex", gap: 8, margin: 0 }} />;',
          "}",
          "",
        ].join("\n"),
        "src/features/demo/Box.tsx",
      );
      const multiStyleErrors = multiKeyMessages.filter(
        (m) => m.ruleId === "no-restricted-syntax",
      );
      expect(multiStyleErrors).toHaveLength(1);
      expect(multiStyleErrors[0].message).toContain("CSS class");

      const spreadMessages = await lintText(
        [
          "const base = {};",
          "export function SpreadBox() {",
          "  return <div style={{ ...base, padding: 12 }} />;",
          "}",
          "",
        ].join("\n"),
        "src/features/demo/SpreadBox.tsx",
      );
      expect(
        spreadMessages.filter((m) => m.ruleId === "no-restricted-syntax"),
      ).toHaveLength(1);
    });

    it("fails on a style prop that sets a custom property not named --local-*", async () => {
      for (const name of ["--accent-default", "--progress"]) {
        const messages = await lintText(
          `export const Box = () => <div style={{ "${name}": "40%" }} />;
`,
          "src/features/demo/Box.tsx",
        );
        expect(messages.map((m) => m.ruleId), name).toEqual(["no-restricted-syntax"]);
        expect(messages[0].message).toContain("--local-");
      }
    });

    it("fails on bare hex colour literals in app and feature code", async () => {
      const messages = await lintText(
        ['export const ACCENT = "#2563EB";', ""].join("\n"),
        "src/features/demo/colors.ts",
      );
      expect(messages.some((m) => m.ruleId === "no-restricted-syntax")).toBe(true);
      expect(messages.some((m) => m.message.includes("semantic CSS variable"))).toBe(true);
    });

    it("forbids disabling no-restricted-syntax via eslint-disable comments", async () => {
      const messages = await lintText(
        [
          "// eslint-disable-next-line no-restricted-syntax",
          'export const ACCENT = "#2563EB";',
          "",
        ].join("\n"),
        "src/features/demo/bypass.ts",
      );
      expect(
        messages.some(
          (m) => m.ruleId === "@eslint-community/eslint-comments/no-restricted-disable",
        ),
      ).toBe(true);
    });

    it("fails when an unused suppression in eslint-suppressions.json has not been pruned", () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "eslint-suppress-"));
      try {
        const suppressionsPath = path.join(tempDir, "eslint-suppressions.json");
        fs.writeFileSync(
          suppressionsPath,
          JSON.stringify(
            {
              "src/lib/breakpoints.ts": {
                "no-restricted-syntax": { count: 1 },
              },
            },
            null,
            2,
          ),
        );

        const result = spawnSync(
          process.execPath,
          [
            ESLINT_BIN,
            "--suppressions-location",
            suppressionsPath,
            "src/lib/breakpoints.ts",
          ],
          { cwd: REPO_ROOT, encoding: "utf8" },
        );

        expect(result.status).not.toBe(0);
        expect(`${result.stdout}${result.stderr}`).toMatch(/unpruned|suppressions?/i);
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });
});

describe("shared component rule", () => {
  const RULE = "qrew-ui/use-shared-components";
  const FEATURE = "src/features/demo/DemoView.tsx";
  async function lintJsx(jsx, file = FEATURE) {
    const messages = await lintText(`export const Demo = () => ${jsx};\n`, file);
    return messages.filter((m) => m.ruleId === RULE);
  }

  describe("happy paths", () => {
    it("allows the shared components and roles they do not cover", async () => {
      for (const jsx of ["<DataTable />", "<Modal />", "<Tabs />", '<div role="group" />', "<div role={role} />"]) {
        expect(await lintJsx(jsx)).toEqual([]);
      }
    });
  });

  describe("edge cases", () => {
    it("exempts the shared components, print documents, matrices and the gallery", async () => {
      for (const file of [
        "src/components/ui/DataTable.tsx",
        "src/components/invoice-document/DocumentTable.tsx",
        "src/components/invoice-paper/InvoicePaper.tsx",
        "src/features/office-config/FileTransitionsMatrix.tsx",
        "src/features/platform/PlanEntitlementMatrix.tsx",
        "src/features/ui-components/UiComponentsTableView.tsx",
      ]) {
        expect(await lintJsx("<table />", file)).toEqual([]);
      }
    });

    it("finds a role inside an expression, and reports an element once", async () => {
      expect(await lintJsx('<div role={open ? "tablist" : "group"} />')).toHaveLength(1);
      expect(await lintJsx("<div role={`menu`} />")).toHaveLength(1);
      expect(await lintJsx('<dialog role="dialog" />')).toHaveLength(1);
    });
  });

  describe("error cases", () => {
    it("fails on hand-made versions and names the component to use", async () => {
      for (const [jsx, component] of [
        ["<table />", "DataTable"],
        ["<dialog />", "Modal"],
        ['<div role="dialog" />', "Drawer"],
        ['<div role="alertdialog" />', "ConfirmDialog"],
        ['<div role="tablist" />', "SegmentedPills"],
        ['<ul role="menu" />', "DropdownMenu"],
        ['<span role="switch" />', "Switch"],
      ]) {
        const messages = await lintJsx(jsx);
        expect(messages).toHaveLength(1);
        expect(messages[0].message).toContain(component);
      }
    });

    it("forbids disabling the rule, also outside features", async () => {
      for (const file of [FEATURE, "src/lib/demo.tsx"]) {
        const messages = await lintText(
          `// eslint-disable-next-line ${RULE}\nexport const Demo = () => <table />;\n`,
          file,
        );
        expect(messages.map((m) => m.ruleId)).toContain(
          "@eslint-community/eslint-comments/no-restricted-disable",
        );
      }
    });
  });
});

describe("data-layer import rule", () => {
  describe("happy paths", () => {
    it("allows @/api hooks and @/lib/types in features", async () => {
      const messages = await lintImport(
        [
          'export { useTenants } from "@/api";',
          'export type { Tenant } from "@/lib/types";',
        ].join("\n"),
        "src/features/demo/DemoView.tsx",
      );
      expect(messages).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("lets feature tests import seed data, but still not the data store", async () => {
      for (const file of [
        "src/features/demo/__tests__/demo.ts",
        "src/features/demo/demo.test.tsx",
      ]) {
        expect(await lintImport(SEED_DATA_IMPORT, file), file).toEqual([]);
        expect(await lintImport(DATA_STORE_IMPORT, file), file).toHaveLength(1);
      }
    });

    it("leaves code outside src/features/** alone", async () => {
      for (const file of ["src/components/shell/Shell.tsx", "src/mocks/handlers.ts"]) {
        expect(await lintImport(DATA_STORE_IMPORT, file)).toEqual([]);
        expect(await lintImport(STORE_HOOK_IMPORT, file)).toEqual([]);
        expect(await lintImport(SEED_DATA_IMPORT, file)).toEqual([]);
      }
    });

    it("keeps migrated screens out of the suppressions baseline", () => {
      const suppressions = JSON.parse(
        fs.readFileSync(path.join(REPO_ROOT, "eslint-suppressions.json"), "utf8"),
      );
      const migrated = [
        "PlatformTenantsView.tsx",
        "PlatformArchiveView.tsx",
        "TenantFormModals.tsx",
        "TenantInfoAndDeleteModals.tsx",
        "PlansEntitlementsView.tsx",
        "PlanModals.tsx",
        "PlanTenantsPanel.tsx",
        "plans-query.ts",
      ];
      for (const name of migrated) {
        const file = `src/features/platform/${name}`;
        expect(fs.existsSync(path.join(REPO_ROOT, file)), file).toBe(true);
        expect(suppressions[file]?.["no-restricted-imports"], file).toBeUndefined();
      }
    });
  });

  describe("error cases", () => {
    it("fails on the data store, sub-modules, repository and the store hook, pointing to @/api", async () => {
      for (const statement of [
        DATA_STORE_IMPORT,
        'export { LocalStorageQrewRepository } from "@/lib/repository";',
        'export { getTenants } from "@/lib/store/tenancy/tenants";',
        STORE_HOOK_IMPORT,
      ]) {
        const messages = await lintImport(statement, "src/features/demo/DemoView.tsx");
        expect(messages, statement).toHaveLength(1);
        expect(messages[0].message).toContain("@/api");
      }
    });

    it("fails on seed data and seed sub-modules, by alias or relative path, pointing to @/api", async () => {
      for (const file of [
        "src/features/demo/DemoView.tsx",
        "src/features/platform/legacy-tenant-actions.tsx",
      ]) {
        for (const statement of [
          SEED_DATA_IMPORT,
          'export { TENANCY_SEED } from "@/lib/seed/tenancy";',
          'export { DEFAULT_DATA } from "../../lib/seed-data";',
        ]) {
          const messages = await lintImport(statement, file);
          expect(messages, `${file}: ${statement}`).toHaveLength(1);
          expect(messages[0].message).toContain("@/api");
        }
      }
    });

    it("fails on relative paths and type-only imports", async () => {
      for (const statement of [
        'export { slugifyTenantName } from "../../lib/data-store";',
        'export { getSharedDataStore } from "../../components/providers/StoreProvider";',
        'export type { DataStore } from "@/lib/data-store";',
        'export type { QrewStoreHookResult } from "@/components/providers/StoreProvider";',
      ]) {
        const messages = await lintImport(statement, "src/features/demo/DemoView.tsx");
        expect(messages, statement).toHaveLength(1);
      }
    });

    it("forbids disabling no-restricted-imports via eslint-disable comments", async () => {
      const messages = await lintText(
        `// eslint-disable-next-line no-restricted-imports\n${DATA_STORE_IMPORT}\n`,
        "src/features/demo/bypass.ts",
      );
      expect(
        messages.some(
          (m) => m.ruleId === "@eslint-community/eslint-comments/no-restricted-disable",
        ),
      ).toBe(true);
    });
  });
});

const FETCH_CALL = 'export const load = () => fetch("/api/v1/platform/tenants");\n';
const FETCH_RULES = ["no-restricted-globals", "no-restricted-properties"];
const NO_USE = "@eslint-community/eslint-comments/no-use";
const NO_RESTRICTED_DISABLE = "@eslint-community/eslint-comments/no-restricted-disable";

async function ruleIds(code, relativeFilePath) {
  return (await lintText(code, relativeFilePath)).map((m) => m.ruleId);
}

describe("network access rule", () => {
  describe("happy paths", () => {
    it("allows fetch in the typed client", async () => {
      expect(await ruleIds(FETCH_CALL, "src/api/client.ts")).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("exempts tests", async () => {
      for (const file of ["src/mocks/__tests__/helpers.ts", "src/lib/slugs.test.ts"]) {
        expect(await ruleIds(FETCH_CALL, file), file).toEqual([]);
      }
    });

    it("allows a property or method that is only named fetch", async () => {
      const code = "export const run = (repo: { fetch(): void }) => repo.fetch();\n";
      expect(await ruleIds(code, "src/lib/repo.ts")).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("fails on fetch anywhere else in src, primitives and theme included", async () => {
      for (const file of [
        "src/api/hooks.ts",
        "src/features/demo/load.ts",
        "src/components/ui/load.ts",
        "src/theme/load.ts",
      ]) {
        const messages = await lintText(FETCH_CALL, file);
        expect(messages.map((m) => m.ruleId), file).toEqual(["no-restricted-globals"]);
        expect(messages[0].message).toContain("src/api/client.ts");
      }
    });

    it("fails on window.fetch, globalThis.fetch and self.fetch", async () => {
      for (const object of ["window", "globalThis", "self"]) {
        const code = `export const load = () => ${object}.fetch("/api/v1/x");\n`;
        expect(await ruleIds(code, "src/lib/load.ts"), object).toContain("no-restricted-properties");
      }
    });

    it("forbids disabling the fetch rules", async () => {
      for (const rule of FETCH_RULES) {
        const code = `// eslint-disable-next-line ${rule}\n${FETCH_CALL}`;
        expect(await ruleIds(code, "src/features/demo/bypass.ts"), rule).toContain(
          NO_RESTRICTED_DISABLE,
        );
      }
    });
  });
});

describe("inline eslint comments", () => {
  describe("happy paths", () => {
    it("allows disable and enable comments for unrestricted rules", async () => {
      const code = [
        "/* eslint-disable @typescript-eslint/no-explicit-any */",
        "export const a: any = 1;",
        "/* eslint-enable @typescript-eslint/no-explicit-any */",
        "export const b: any = 2; // eslint-disable-line @typescript-eslint/no-explicit-any",
        "",
      ].join("\n");
      expect(await ruleIds(code, "src/features/demo/any.ts")).toEqual([]);
    });

    it("finds no inline configuration of eslint-comments rules in the repository", () => {
      expect(findInlineConfigBypasses()).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("applies to primitives, theme and tests too", async () => {
      for (const file of [
        "src/components/ui/x.ts",
        "src/theme/x.ts",
        "src/features/demo/__tests__/x.test.ts",
      ]) {
        const code = '/* eslint no-var: "off" */\nexport {};\n';
        expect(await ruleIds(code, file), file).toContain(NO_USE);
      }
    });
  });

  describe("error cases", () => {
    it("fails on an inline rule config that switches off a #20 or boundary rule", async () => {
      for (const rule of [
        "no-restricted-syntax",
        "no-restricted-imports",
        "qrew/import-boundaries",
        "no-restricted-globals",
      ]) {
        const code = `/* eslint ${rule}: "off" */\nexport {};\n`;
        expect(await ruleIds(code, "src/features/demo/bypass.ts"), rule).toContain(NO_USE);
      }
    });

    it("forbids disabling the comment rules", async () => {
      for (const comment of [
        `/* eslint-disable ${NO_USE} */\n/* eslint no-var: "off" */`,
        `/* eslint-disable */\n/* eslint no-var: "off" */`,
      ]) {
        const ids = await ruleIds(`${comment}\nexport {};\n`, "src/features/demo/bypass.ts");
        expect(ids, comment).toContain(NO_RESTRICTED_DISABLE);
      }
    });

    it("catches the comment that switches no-use itself off, which ESLint cannot", () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "eslint-inline-"));
      try {
        fs.mkdirSync(path.join(tempDir, "src"));
        fs.writeFileSync(
          path.join(tempDir, "src/bypass.ts"),
          `export {};\n/* eslint\n  ${NO_USE}: "off",\n  no-restricted-imports: "off" */\n`,
        );
        expect(findInlineConfigBypasses({ rootDir: tempDir })).toEqual([
          expect.stringContaining("src/bypass.ts:2"),
        ]);
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    });
  });
});
