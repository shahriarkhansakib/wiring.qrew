// Tests for ESLint design-system rules in eslint.config.mjs.
// Uses ESLint's Node API against the real flat config and tests bulk suppression pruning.
// Uses Vitest globals (describe, it, expect, beforeEach, afterEach).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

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
          '  return <div style={{ "--progress": "40%" }} />;',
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
    it("leaves code outside src/features/** alone", async () => {
      for (const file of ["src/components/shell/Shell.tsx", "src/mocks/handlers.ts"]) {
        expect(await lintImport(DATA_STORE_IMPORT, file)).toEqual([]);
        expect(await lintImport(STORE_HOOK_IMPORT, file)).toEqual([]);
      }
    });

    it("lets the All Tenants bridge use the store hook but not the data store", async () => {
      const bridge = "src/features/platform/legacy-tenant-actions.tsx";
      expect(await lintImport(STORE_HOOK_IMPORT, bridge)).toEqual([]);
      expect(await lintImport(DATA_STORE_IMPORT, bridge)).toHaveLength(1);
      expect(
        await lintImport(
          'export { getSharedDataStore } from "@/components/providers/StoreProvider";',
          bridge,
        ),
      ).toHaveLength(1);
    });

    it("keeps migrated screens out of the suppressions baseline", () => {
      const suppressions = JSON.parse(
        fs.readFileSync(path.join(REPO_ROOT, "eslint-suppressions.json"), "utf8"),
      );
      const migrated = [
        "PlatformTenantsView.tsx",
        "legacy-tenant-actions.tsx",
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
    it("fails on the data store and the store hook, pointing to @/api", async () => {
      for (const statement of [DATA_STORE_IMPORT, STORE_HOOK_IMPORT]) {
        const messages = await lintImport(statement, "src/features/demo/DemoView.tsx");
        expect(messages).toHaveLength(1);
        expect(messages[0].message).toContain("@/api");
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
