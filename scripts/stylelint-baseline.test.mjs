// Tests for scripts/stylelint-baseline.mjs and stylelint.config.mjs.
// Uses temporary directories and Stylelint's Node API so tests are isolated and fast.
// Uses Vitest globals (describe, it, expect, beforeEach, afterEach).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  compareAgainstBaseline,
  formatBaseline,
  formatFailureReport,
  runStylelintBaseline,
} from "./stylelint-baseline.mjs";
import { collectKnownTokens } from "./stylelint-tokens.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_SOURCE = path.join(REPO_ROOT, "stylelint.config.mjs");

let tempDir;

function write(rel, content) {
  const full = path.join(tempDir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

function read(rel) {
  return fs.readFileSync(path.join(tempDir, rel), "utf8");
}

async function runOnTemp({ update = false } = {}) {
  return runStylelintBaseline({
    rootDir: tempDir,
    files: ["src/**/*.css"],
    configFile: CONFIG_SOURCE,
    baselinePath: path.join(tempDir, "stylelint-baseline.json"),
    update,
  });
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "stylelint-baseline-"));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("stylelint-baseline", () => {
  describe("happy paths", () => {
    it("allows the six shared breakpoints and token borders", async () => {
      const queries = ["max-width: 639px", "max-width: 1023px", "max-width: 1439px"].concat(
        ["min-width: 640px", "min-width: 1024px", "min-width: 1440px"],
        ["min-width: 640px) and (max-width: 1023px"],
      );
      write(
        "src/styles/shared.css",
        [
          ...queries.map((q) => `@media (${q}) { a { margin: 0; } }`),
          "a { border: 1px solid var(--border-subtle); outline: none; border-top: 0; }",
          "",
        ].join("\n"),
      );
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.message).toContain("baseline OK");
      expect(res.totals.total).toBe(0);
    });

    it("allows design-system tokens, currentColor, 0, and 1px borders", async () => {
      write(
        "src/styles/clean.css",
        [
          ".card {",
          "  padding: var(--space-3);",
          "  margin: 0;",
          "  color: var(--accent-default);",
          "  border-color: currentColor;",
          "  border-width: 1px;",
          "  box-shadow: var(--shadow-sm);",
          "  transition: opacity var(--motion-duration-fast) var(--motion-ease-standard);",
          "}",
          "",
        ].join("\n"),
      );
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(true);
      expect(res.totals.total).toBe(0);
    });

    it("passes when live violations match the committed baseline exactly", async () => {
      write("src/styles/legacy.css", ".box { padding: 12px; color: #2563EB; }\n");

      const updated = await runOnTemp({ update: true });
      expect(updated.ok).toBe(true);
      expect(updated.counts).toEqual({
        "src/styles/legacy.css": {
          "color-no-hex": 1,
          "scale-unlimited/declaration-strict-value": 2,
        },
      });

      const checked = await runOnTemp();
      expect(checked.ok).toBe(true);
      expect(checked.message).toContain("0 new violations");
    });

    it("writes deterministically sorted keys in stylelint-baseline.json on --update", async () => {
      write("src/styles/z.css", ".z { z-index: 999; }\n");
      write("src/styles/a.css", ".a { color: #111111; }\n");

      await runOnTemp({ update: true });
      const raw = read("stylelint-baseline.json");
      expect(Object.keys(JSON.parse(raw))).toEqual(["src/styles/a.css", "src/styles/z.css"]);
      expect(raw.endsWith("\n")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("leaves media queries that are not about width alone", async () => {
      const queries = [
        "(prefers-reduced-motion: reduce)",
        "print",
        "(pointer: coarse)",
        "(forced-colors: active)",
      ];
      write("src/styles/queries.css", queries.map((q) => `@media ${q} { a { margin: 0; } }\n`).join(""));
      write("stylelint-baseline.json", formatBaseline({}));

      expect((await runOnTemp()).totals.total).toBe(0);
    });

    it("fails on breakpoints that are off by one", async () => {
      write(
        "src/styles/off-by-one.css",
        ["max-width: 640px", "max-width: 1024px", "min-width: 639px"]
          .map((q) => `@media (${q}) { a { margin: 0; } }\n`)
          .join(""),
      );
      expect((await runOnTemp({ update: true })).counts["src/styles/off-by-one.css"]).toEqual({
        "media-feature-name-value-allowed-list": 3,
      });
    });

    it("counts a hex border once, and accepts mixes and widths built on tokens", async () => {
      write(
        "src/styles/borders.css",
        [
          "a { border: 1px solid #ccc; }",
          "b { border: 1px solid color-mix(in oklab, var(--border-subtle) 50%, transparent); }",
          "i { border: calc(var(--space-1) / 2) solid var(--border-subtle); }",
          "u { border-radius: var(--radius-sm); border-style: solid; }",
          "@media (forced-colors: active) { a { outline: 2px solid Highlight; } }",
          "",
        ].join("\n"),
      );
      expect((await runOnTemp({ update: true })).counts["src/styles/borders.css"]).toEqual({
        "color-no-hex": 1,
      });
    });

    it("allows calc() expressions that reference design tokens", async () => {
      write(
        "src/styles/calc.css",
        ".card { padding: calc(var(--space-2) * 2); gap: calc(var(--space-1) + 1px); }\n",
      );
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(true);
      expect(res.totals.total).toBe(0);
    });

    it("allows height and min-height pixel values per amendment #2", async () => {
      write("src/styles/sizes.css", ".dot { height: 18px; min-height: 42px; }\n");
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(true);
    });

    it("ignores src/theme/** stylesheets completely", async () => {
      write("src/theme/styles/tokens.css", ".t { color: #2563EB; z-index: 999; }\n");
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(true);
      expect(res.counts).toEqual({});
    });

    it("allows hex colors in src/styles/tokens.css only", async () => {
      write("src/styles/tokens.css", ":root { --brand-blue: #2563EB; }\n");
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(true);
    });

    it("removes a file entry from the baseline once all its violations are fixed", async () => {
      write("src/styles/cleanup.css", ".box { padding: 12px; }\n");
      await runOnTemp({ update: true });
      expect(JSON.parse(read("stylelint-baseline.json"))).toHaveProperty("src/styles/cleanup.css");

      write("src/styles/cleanup.css", ".box { padding: var(--space-3); }\n");
      await runOnTemp({ update: true });
      expect(JSON.parse(read("stylelint-baseline.json"))).toEqual({});
    });

    it("reports moved or renamed baselined files clearly", () => {
      const comparison = compareAgainstBaseline(
        { "src/styles/renamed.css": { "color-no-hex": 1 } },
        { "src/styles/original.css": { "color-no-hex": 1 } },
      );

      expect(comparison.ok).toBe(false);
      const report = formatFailureReport(comparison);
      expect(report).toContain("src/styles/renamed.css");
      expect(report).toContain("src/styles/original.css");
      expect(report).toContain("pnpm lint:css:baseline");
    });
  });

  describe("error cases", () => {
    it("fails on any other breakpoint in a CSS Module and lists the allowed ones", async () => {
      write("src/features/demo/Demo.module.css", "@media (max-width: 900px) { .a { margin: 0; } }\n");
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      for (const width of ["639px", "1023px", "1439px", "640px", "1024px", "1440px"]) {
        expect(res.message).toContain(width);
      }
    });

    it("fails on range syntax, which would get round the breakpoint list", async () => {
      write(
        "src/styles/range.css",
        "@media (width < 700px) { a { margin: 0; } }\n@media (400px <= width <= 700px) { a { margin: 0; } }\n",
      );
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.counts["src/styles/range.css"]["media-feature-range-notation"]).toBeGreaterThanOrEqual(2);
    });

    it("fails on literal colours in border and outline shorthands, also behind a disable comment", async () => {
      const values = [
        "border: 1px solid rgb(0 0 0 / 20%)",
        "border-top: 1px solid rgba(0, 0, 0, 0.2)",
        "border-inline-start: 1px solid hsl(0 0% 80%)",
        "border: 1px solid white",
        "outline: 2px solid red",
        "border: 1px solid color-mix(in oklab, red, white)",
      ];
      write(
        "src/features/demo/Border.module.css",
        `/* stylelint-disable */\n${values.map((v) => `.a { ${v}; }`).join("\n")}\n`,
      );
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.counts["src/features/demo/Border.module.css"]["qrew/border-colors"]).toBe(values.length);
    });

    it("applies the token rules to CSS Modules next to a feature", async () => {
      write("src/features/demo/Foo.module.css", ".foo {\n  padding: 12px;\n}\n");
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.totals.total).toBe(1);
    });

    it("fails on raw z-index values", async () => {
      write("src/styles/layer.css", ".overlay { z-index: 1200; }\n");
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.message).toContain("scale-unlimited/declaration-strict-value");
      expect(res.message).toContain("z-index");
    });

    it("fails on raw ms/s durations in transition or animation shorthands", async () => {
      write("src/styles/motion.css", ".fade { transition: opacity 200ms ease; }\n");
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.message).toContain("declaration-property-value-disallowed-list");
      expect(res.message).toContain("var(--motion-duration-*)");
    });

    it("fails on hex colors in workspace stylesheets like office.css", async () => {
      write("src/styles/office.css", ".badge { color: #2563EB; }\n");
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.message).toContain("color-no-hex");
    });

    it("ignores stylelint-disable comments so they cannot hide violations", async () => {
      write(
        "src/styles/bypass.css",
        [
          "/* stylelint-disable */",
          ".sneaky-all { color: #2563EB; }",
          "/* stylelint-enable */",
          "/* stylelint-disable-next-line color-no-hex */",
          ".sneaky-next { color: #111111; z-index: 1200; }",
          "",
        ].join("\n"),
      );
      write("stylelint-baseline.json", formatBaseline({}));

      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.counts["src/styles/bypass.css"]["color-no-hex"]).toBe(2);
      expect(res.counts["src/styles/bypass.css"]["scale-unlimited/declaration-strict-value"]).toBe(
        3,
      );
    });

    it("fails when a baselined file adds a new violation above its baseline count", async () => {
      write("src/styles/growing.css", ".box { z-index: 100; }\n");
      await runOnTemp({ update: true });

      write("src/styles/growing.css", ".box { z-index: 100; } .other { z-index: 200; }\n");
      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.message).toContain("baseline 1 -> found 2");
    });

    it("fails when violations are fixed without updating stylelint-baseline.json", async () => {
      write("src/styles/fixed.css", ".box { z-index: 100; }\n");
      await runOnTemp({ update: true });

      write("src/styles/fixed.css", ".box { z-index: var(--z-sticky); }\n");
      const res = await runOnTemp();
      expect(res.ok).toBe(false);
      expect(res.message).toContain("pnpm lint:css:baseline");
    });
  });
});

const AD_HOC = "qrew/no-ad-hoc-tokens";
const KNOWN = "qrew/known-tokens";

/** Rule counts for one stylesheet linted with the real config. */
async function lintCss(css, rel = "src/features/demo/Demo.module.css") {
  write(rel, `${css}\n`);
  const res = await runOnTemp({ update: true });
  return res.counts[rel] ?? {};
}

describe("design token rules", () => {
  describe("happy paths", () => {
    it("allows tokens from tokens.css and from the theme engine", async () => {
      const css = ".a { padding: var(--space-3); color: var(--text-primary); width: var(--sidebar-width); }";
      expect(await lintCss(css)).toEqual({});
    });

    it("allows --local-* definitions in a CSS Module", async () => {
      expect(await lintCss(".a { --local-gap: var(--space-2); gap: var(--local-gap); }")).toEqual({});
    });

    it("allows definitions in src/styles/tokens.css", async () => {
      expect(await lintCss(":root { --brand-blue: #2563EB; }", "src/styles/tokens.css")).toEqual({});
    });
  });

  describe("edge cases", () => {
    it("allows var(--local-*) without a definition, also in a global stylesheet", async () => {
      expect(await lintCss(".a { width: var(--local-progress); }", "src/styles/x.css")).toEqual({});
    });

    it("allows framework variables", async () => {
      const css = ".a { font-family: var(--font-geist-sans, sans-serif); outline-width: var(--tw-ring-width); }";
      expect(await lintCss(css)).toEqual({});
    });

    it("reads the known tokens from the token files, imports included", () => {
      write("src/styles/tokens.css", ":root{--space-9: 9px}\n/* --commented-out: 1px; */\n");
      write("src/theme/styles/styles.css", "@import './tokens.css';\n");
      write("src/theme/styles/tokens.css", ":root { --bg-new: red; }\n");
      write("src/theme/styles/tailwind.css", "@theme inline { --color-accent: red; }\n");
      write("src/theme/types.ts", "export interface SemanticTokens {\n  '--runtime-only': string;\n}\n");

      expect([...collectKnownTokens(tempDir)].sort()).toEqual([
        "--bg-new",
        "--runtime-only",
        "--space-9",
      ]);
    });
  });

  describe("error cases", () => {
    it("fails on an ad-hoc token in a feature stylesheet", async () => {
      expect(await lintCss(".a { --brand-blue: var(--accent-default); }")).toEqual({ [AD_HOC]: 1 });
    });

    it("fails on --local-* defined outside a CSS Module", async () => {
      const css = ".a { --local-gap: var(--space-2); }";
      expect(await lintCss(css, "src/styles/x.css")).toEqual({ [AD_HOC]: 1 });
    });

    it("fails on @property for a name that is not allowed", async () => {
      expect(await lintCss('@property --spin { syntax: "<angle>"; inherits: false; initial-value: 0deg; }')).toEqual(
        { [AD_HOC]: 1 },
      );
    });

    it("fails on unknown and legacy tokens, also as a fallback", async () => {
      const css = [
        ".a { color: var(--color-primary); }",
        ".b { color: var(--text-primray, var(--panel-accent)); }",
        ".c { color: var(--color-accent); }",
      ].join("\n");
      expect(await lintCss(css)).toEqual({ [KNOWN]: 4 });
    });

    it("fails when the theme engine's token list cannot be read", () => {
      write("src/styles/tokens.css", ":root {}\n");
      write("src/theme/styles/styles.css", ":root {}\n");
      write("src/theme/types.ts", "export type Renamed = Record<string, string>;\n");
      expect(() => collectKnownTokens(tempDir)).toThrow("SemanticTokens");
    });
  });
});
