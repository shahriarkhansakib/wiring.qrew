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
