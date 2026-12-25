import { defineConfig, globalIgnores } from "eslint/config";
import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import qrew from "./scripts/eslint-import-boundaries.mjs";
import qrewUi from "./scripts/eslint-shared-components.mjs";
import qrewTerms from "./scripts/eslint-ui-terms.mjs";

const STYLE_PROP_MESSAGE =
  'Avoid inline `style` props; use a CSS class with design tokens instead. (Only dynamic values may be set, as `style={{ "--local-name": value }}`.)';

const HEX_COLOR_PATTERN =
  "/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/";

const INVALID_STYLE_PROP_SELECTOR =
  'JSXAttribute[name.name="style"]:matches(' +
  '[value.type!="JSXExpressionContainer"], ' +
  '[value.expression.type!="ObjectExpression"], ' +
  ":has(JSXExpressionContainer > ObjectExpression > SpreadElement), " +
  ":has(JSXExpressionContainer > ObjectExpression > Property[computed=true]), " +
  ':has(JSXExpressionContainer > ObjectExpression > Property[key.type="Identifier"]), ' +
  ':has(JSXExpressionContainer > ObjectExpression > Property[key.type="Literal"]:not([key.value=/^--local-/]))' +
  ")";

const JSX_AND_STYLE_RESTRICTIONS = [
  {
    selector: "JSXOpeningElement[name.name=/^(button|input|select|textarea)$/]",
    message:
      'Use `Button`, `Input`, `Select`, `Textarea`, `Checkbox`, or `Switch` from "@/components/ui" instead of raw HTML form controls.',
  },
  {
    selector: INVALID_STYLE_PROP_SELECTOR,
    message: STYLE_PROP_MESSAGE,
  },
];

const HEX_COLOR_RESTRICTION = {
  selector: `Literal[value=${HEX_COLOR_PATTERN}]`,
  message:
    "Avoid hard-coded hex colors; use a Tier 2 semantic CSS variable (e.g. `var(--accent-default)`, `var(--bg-surface)`, `var(--text-primary)`) instead.",
};

// Data layer: screens use the `@/api` hooks, never the browser store.
// The globs match both the `@/` alias and relative paths.
const DATA_STORE_RESTRICTION = {
  group: ["**/lib/data-store", "**/lib/repository", "**/lib/store", "**/lib/store/**"],
  message:
    "Screens must not import the data store; use the `@/api` hooks (types come from `@/lib/types`).",
};

const STORE_PROVIDER_RESTRICTION = {
  group: ["**/providers/StoreProvider"],
  message:
    "Screens must not use `useQrewStore` or the shared store; use the `@/api` hooks (types come from `@/lib/types`).",
};

const SEED_DATA_RESTRICTION = {
  group: ["**/lib/seed-data", "**/lib/seed", "**/lib/seed/**"],
  message:
    "Screens must not read seed data, which skips the API; use the `@/api` hooks (types come from `@/lib/types`).",
};

// Only the typed client calls the network, so every request is checked against its contract.
const FETCH_MESSAGE =
  "Only src/api/client.ts calls `fetch`; use the `@/api` client or hooks so the response is checked against its contract.";

// Disable comments cannot bypass these, anywhere in src/.
const UNDISABLEABLE_EVERYWHERE = [
  "qrew/import-boundaries",
  "qrew-ui/use-shared-components",
  "qrew-terms/no-legacy-terms",
  "qrew-terms/no-hardcoded-domain-terms",
  "no-restricted-globals",
  "no-restricted-properties",
  "@eslint-community/eslint-comments/*",
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Comments may only disable or enable rules: an inline `/* eslint rule: "off" */` would get
    // round the rules below. scripts/check-eslint-inline-config.mjs covers switching this one off.
    files: ["src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    plugins: {
      "@eslint-community/eslint-comments": eslintComments,
    },
    rules: {
      "@eslint-community/eslint-comments/no-use": [
        "error",
        {
          allow: [
            "eslint-disable",
            "eslint-disable-line",
            "eslint-disable-next-line",
            "eslint-enable",
          ],
        },
      ],
      "@eslint-community/eslint-comments/no-restricted-disable": [
        "error",
        ...UNDISABLEABLE_EVERYWHERE,
      ],
    },
  },
  {
    files: ["src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    ignores: ["src/api/client.ts", "src/**/__tests__/**", "src/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-globals": ["error", { name: "fetch", message: FETCH_MESSAGE }],
      "no-restricted-properties": [
        "error",
        ...["window", "globalThis", "self"].map((object) => ({
          object,
          property: "fetch",
          message: FETCH_MESSAGE,
        })),
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/**", "src/theme/**"],
    rules: {
      "@eslint-community/eslint-comments/no-restricted-disable": [
        "error",
        "no-restricted-syntax",
        "no-restricted-imports",
        ...UNDISABLEABLE_EVERYWHERE,
      ],
      "no-restricted-syntax": [
        "error",
        ...JSX_AND_STYLE_RESTRICTIONS,
        HEX_COLOR_RESTRICTION,
      ],
    },
  },
  {
    // Import boundaries between folders (see .agents/references/feature-structure.md).
    files: ["src/**/*.{ts,tsx}"],
    plugins: { qrew },
    rules: {
      "qrew/import-boundaries": "error",
    },
  },
  {
    // Shared components (see "Sharing" in .agents/rules/ui-design-standards.md).
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      // They are the shared components, and the theme engine is a portable copy.
      "src/components/ui/**",
      "src/theme/**",
      // Documents laid out for print, not lists.
      "src/components/invoice-document/**",
      "src/components/invoice-paper/**",
      // Grids where every cell is a control, not lists.
      "src/features/office-config/FileTransitionsMatrix.tsx",
      "src/features/office-config/OfficeSectionFieldsEditor.tsx",
      "src/features/platform/PlanEntitlementMatrix.tsx",
      // The component gallery.
      "src/features/ui-components/**",
    ],
    plugins: { "qrew-ui": qrewUi },
    rules: {
      "qrew-ui/use-shared-components": "error",
    },
  },
  {
    // UI terminology guard: fail on new hard-coded "shop" or "store" copy in features/components.
    files: ["src/features/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    ignores: ["src/**/__tests__/**", "src/**/*.test.{ts,tsx}", "src/**/*.spec.{ts,tsx}"],
    plugins: { "qrew-terms": qrewTerms },
    rules: {
      "qrew-terms/no-legacy-terms": "error",
    },
  },
  {
    // Tenant/office/member words come from `@/lib/terms`; the component gallery's sample data is exempt.
    files: ["src/features/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
    ignores: [
      "src/features/ui-components/**",
      "src/**/__tests__/**",
      "src/**/*.test.{ts,tsx}",
      "src/**/*.spec.{ts,tsx}",
    ],
    plugins: { "qrew-terms": qrewTerms },
    rules: {
      "qrew-terms/no-hardcoded-domain-terms": "error",
    },
  },
  {
    files: ["src/lib/**/*.{ts,tsx}", "src/**/__tests__/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/**", "src/theme/**"],
    rules: {
      "no-restricted-syntax": ["error", ...JSX_AND_STYLE_RESTRICTIONS],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [DATA_STORE_RESTRICTION, STORE_PROVIDER_RESTRICTION, SEED_DATA_RESTRICTION],
        },
      ],
    },
  },
  {
    // Tests may build their fixtures from the seed data; the store stays blocked.
    files: ["src/features/**/__tests__/**/*.{ts,tsx}", "src/features/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [DATA_STORE_RESTRICTION, STORE_PROVIDER_RESTRICTION] },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".agents/**",
    // Generated by scripts/sync-agent-config.mjs from .agents/ (see AGENTS.md).
    ".claude/**",
    // Generated by `msw init public` (see src/mocks/AGENTS.md).
    "public/mockServiceWorker.js",
    // Generated by `pnpm schema:erd` from docs/schema/qrew1.sql.
    "docs/schema/erd/**",
  ]),
]);

export default eslintConfig;
