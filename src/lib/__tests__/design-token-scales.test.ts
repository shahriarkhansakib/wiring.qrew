import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BREAKPOINTS, MEDIA_QUERIES } from "../breakpoints";

const ROOT_DIR = path.resolve(process.cwd());
const TOKENS_CSS_PATH = path.join(ROOT_DIR, "src/styles/tokens.css");
const UI_DIR_PATH = path.join(ROOT_DIR, "src/components/ui");
const UI_PRIMITIVES_CSS_PATH = path.join(ROOT_DIR, "src/styles/ui-primitives.css");

function readTokensCss(): string {
  return fs.readFileSync(TOKENS_CSS_PATH, "utf8");
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function extractMatchingBlock(source: string, headerPattern: RegExp): string {
  const match = headerPattern.exec(source);
  if (!match) return "";
  const openBraceIdx = source.indexOf("{", match.index);
  if (openBraceIdx === -1) return "";

  let depth = 0;
  for (let i = openBraceIdx; i < source.length; i++) {
    const ch = source[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return source.slice(openBraceIdx + 1, i);
      }
    }
  }
  return "";
}

function parseCustomProps(block: string): Record<string, string> {
  const result: Record<string, string> = {};
  const regex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(block)) !== null) {
    result[m[1]] = m[2].trim();
  }
  return result;
}

function parsePx(value: string): number {
  if (value === "0") return 0;
  const match = value.match(/^(-?\d+(?:\.\d+)?)px$/);
  if (!match) {
    throw new Error(`Expected px value, received: ${value}`);
  }
  return Number(match[1]);
}

function parseDurationMs(value: string): number {
  const msMatch = value.match(/^(-?\d+(?:\.\d+)?)ms$/);
  if (msMatch) return Number(msMatch[1]);
  const sMatch = value.match(/^(-?\d+(?:\.\d+)?)s$/);
  if (sMatch) return Number(sMatch[1]) * 1000;
  throw new Error(`Expected ms/s duration, received: ${value}`);
}

const CSS_CHECKED_PROPS = new Set([
  "padding",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "padding-block",
  "padding-inline",
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "margin-block",
  "margin-inline",
  "gap",
  "row-gap",
  "column-gap",
  "font-size",
  "font-weight",
  "z-index",
  "height",
  "transition",
  "transition-duration",
]);

const TSX_STYLE_PROP_MAP: Record<string, string> = {
  padding: "padding",
  paddingTop: "padding-top",
  paddingRight: "padding-right",
  paddingBottom: "padding-bottom",
  paddingLeft: "padding-left",
  paddingBlock: "padding-block",
  paddingInline: "padding-inline",
  margin: "margin",
  marginTop: "margin-top",
  marginRight: "margin-right",
  marginBottom: "margin-bottom",
  marginLeft: "margin-left",
  marginBlock: "margin-block",
  marginInline: "margin-inline",
  gap: "gap",
  rowGap: "row-gap",
  columnGap: "column-gap",
  fontSize: "font-size",
  fontWeight: "font-weight",
  zIndex: "z-index",
  height: "height",
  transition: "transition",
  transitionDuration: "transition-duration",
};

function hasRawValueViolation(propName: string, rawValue: string): boolean {
  const val = rawValue.trim();
  if (!val) return false;

  if (propName === "font-weight" || propName === "z-index") {
    if (/^var\(--/.test(val)) return false;
    if (/^(inherit|initial|unset|auto)$/.test(val)) return false;
    return /^\d+$/.test(val);
  }

  if (propName === "transition" || propName === "transition-duration") {
    return /\b\d+(?:\.\d+)?(?:ms|s)\b/.test(val);
  }

  // Strip var(...) and CSS keywords/percentages/1px hairlines before looking for raw px/rem/numeric sizes.
  const withoutVars = val.replace(/var\([^)]+\)/g, " ");
  if (/(?:^|\s)(?:[2-9]\d*|\d+\.\d+|[1-9]\d+)px\b|\b\d+(?:\.\d+)?rem\b/.test(withoutVars)) {
    return true;
  }

  // Raw unitless non-zero number (e.g., TSX `padding: 12` or `fontSize: 14`)
  if (/^[1-9]\d*(?:\.\d+)?$/.test(val)) {
    return true;
  }

  return false;
}

export function scanRawTokenViolations(filePath: string, content: string): string[] {
  const violations: string[] = [];
  const clean = stripCssComments(content);

  if (filePath.endsWith(".css")) {
    const declRegex = /(?:^|[{;\s])([a-z-]+)\s*:\s*([^;{}]+);/gi;
    let m: RegExpExecArray | null;
    while ((m = declRegex.exec(clean)) !== null) {
      const prop = m[1].toLowerCase();
      if (!CSS_CHECKED_PROPS.has(prop)) continue;
      if (hasRawValueViolation(prop, m[2])) {
        violations.push(`${filePath}: ${prop}: ${m[2].trim()}`);
      }
    }
    return violations;
  }

  if (filePath.endsWith(".tsx") || filePath.endsWith(".ts")) {
    const styleObjRegex = /style=\{\{([\s\S]*?)\}\}/g;
    let blockMatch: RegExpExecArray | null;
    while ((blockMatch = styleObjRegex.exec(clean)) !== null) {
      const objBody = blockMatch[1];
      const propRegex = /\b([a-zA-Z]+)\s*:\s*(?:"([^"]*)"|'([^']*)'|(\d+(?:\.\d+)?))/g;
      let propMatch: RegExpExecArray | null;
      while ((propMatch = propRegex.exec(objBody)) !== null) {
        const jsProp = propMatch[1];
        const cssProp = TSX_STYLE_PROP_MAP[jsProp];
        if (!cssProp) continue;
        const val = propMatch[2] ?? propMatch[3] ?? propMatch[4] ?? "";
        if (hasRawValueViolation(cssProp, val)) {
          violations.push(`${filePath}: style.${jsProp}: ${val}`);
        }
      }
    }
  }

  return violations;
}

function listFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFilesRecursive(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

describe("design token scales", () => {
  const tokensCss = stripCssComments(readTokensCss());
  const rootProps = parseCustomProps(extractMatchingBlock(tokensCss, /^:root\b/m));

  describe("happy paths", () => {
    it("defines all spacing, type, layer, control, icon, and motion scale tokens in :root", () => {
      const requiredTokens = [
        "--space-0",
        "--space-0-5",
        "--space-1",
        "--space-1-5",
        "--space-2",
        "--space-2-5",
        "--space-3",
        "--space-4",
        "--space-5",
        "--space-6",
        "--space-8",
        "--space-10",
        "--space-12",
        "--space-16",
        "--weight-regular",
        "--weight-medium",
        "--weight-semibold",
        "--weight-bold",
        "--leading-none",
        "--type-label-size",
        "--type-sm-size",
        "--type-table-size",
        "--type-body-size",
        "--type-h3-size",
        "--type-h2-size",
        "--type-h1-size",
        "--type-display-size",
        "--type-mono-size",
        "--z-raised",
        "--z-sticky",
        "--z-dropdown",
        "--z-drawer",
        "--z-modal",
        "--z-popover",
        "--z-toast",
        "--z-tooltip",
        "--control-h-sm",
        "--control-h-md",
        "--control-h-lg",
        "--icon-sm",
        "--icon-md",
        "--icon-lg",
        "--motion-duration-fast",
        "--motion-duration-base",
        "--motion-duration-slow",
        "--motion-ease-standard",
        "--motion-ease-emphasized",
        "--motion-duration-overlay",
        "--motion-duration-popover",
        "--motion-ease-overlay",
      ];

      for (const token of requiredTokens) {
        expect(rootProps[token], `Missing token ${token}`).toBeDefined();
      }
    });

    it("keeps spacing, z-index, control heights, icon sizes, and motion durations strictly increasing", () => {
      const spacingKeys = [
        "--space-0",
        "--space-0-5",
        "--space-1",
        "--space-1-5",
        "--space-2",
        "--space-2-5",
        "--space-3",
        "--space-4",
        "--space-5",
        "--space-6",
        "--space-8",
        "--space-10",
        "--space-12",
        "--space-16",
      ];
      const spacingValues = spacingKeys.map((k) => parsePx(rootProps[k]));
      for (let i = 1; i < spacingValues.length; i++) {
        expect(spacingValues[i]).toBeGreaterThan(spacingValues[i - 1]);
      }

      const zKeys = [
        "--z-raised",
        "--z-sticky",
        "--z-dropdown",
        "--z-drawer",
        "--z-modal",
        "--z-popover",
        "--z-toast",
        "--z-tooltip",
      ];
      const zValues = zKeys.map((k) => Number(rootProps[k]));
      for (let i = 1; i < zValues.length; i++) {
        expect(zValues[i]).toBeGreaterThan(zValues[i - 1]);
      }

      const controlHeights = ["--control-h-sm", "--control-h-md", "--control-h-lg"].map((k) =>
        parsePx(rootProps[k]),
      );
      expect(controlHeights).toEqual([28, 32, 40]);

      const iconSizes = ["--icon-sm", "--icon-md", "--icon-lg"].map((k) => parsePx(rootProps[k]));
      expect(iconSizes).toEqual([14, 16, 20]);

      const durations = [
        "--motion-duration-fast",
        "--motion-duration-base",
        "--motion-duration-slow",
      ].map((k) => parseDurationMs(rootProps[k]));
      expect(durations).toEqual([120, 200, 280]);
    });

    it("exports canonical responsive breakpoints in ascending order", () => {
      expect(BREAKPOINTS.sm).toBe(640);
      expect(BREAKPOINTS.md).toBe(1024);
      expect(BREAKPOINTS.lg).toBe(1440);
      expect(MEDIA_QUERIES.tablet).toContain("640px");
      expect(MEDIA_QUERIES.desktop).toContain("1024px");
      expect(MEDIA_QUERIES.wide).toContain("1440px");
    });
  });

  describe("edge cases", () => {
    it("drops every --motion-duration-* token to near zero under prefers-reduced-motion: reduce", () => {
      const reducedBlock = extractMatchingBlock(tokensCss, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
      const reducedProps = parseCustomProps(extractMatchingBlock(reducedBlock, /:root\b/));

      const motionKeys = [
        "--motion-duration-fast",
        "--motion-duration-base",
        "--motion-duration-slow",
        "--motion-duration-overlay",
        "--motion-duration-popover",
      ];
      for (const key of motionKeys) {
        expect(reducedProps[key], `Missing reduced override for ${key}`).toBeDefined();
        expect(parseDurationMs(reducedProps[key])).toBeLessThanOrEqual(1);
      }
    });

    it("raises all control heights to at least 44px under pointer: coarse", () => {
      const coarseBlock = extractMatchingBlock(tokensCss, /@media\s*\(\s*pointer:\s*coarse\s*\)/);
      const coarseProps = parseCustomProps(extractMatchingBlock(coarseBlock, /:root\b/));

      for (const key of ["--control-h-sm", "--control-h-md", "--control-h-lg"]) {
        expect(coarseProps[key], `Missing coarse-pointer override for ${key}`).toBeDefined();
        expect(parsePx(coarseProps[key])).toBeGreaterThanOrEqual(44);
      }
    });

    it("keeps static scale tokens identical under html[data-mode=\"dark\"]", () => {
      expect(tokensCss).not.toMatch(/html\[data-mode=["']dark["']\]/);
    });
  });

  describe("error cases", () => {
    it("detects raw CSS and TSX spacing, typography, z-index, height, and duration values", () => {
      const badCss = `.sample { padding: 12px; font-size: 13px; font-weight: 600; z-index: 1200; height: 32px; transition: opacity 150ms ease; border: 1px solid var(--border-default); }`;
      const badTsx = `<div style={{ gap: "6px", marginBottom: 24, fontWeight: 700, padding: "var(--space-2)" }} />`;

      expect(scanRawTokenViolations("bad.css", badCss)).toHaveLength(6);
      expect(scanRawTokenViolations("bad.tsx", badTsx)).toHaveLength(3);
    });

    it("finds zero raw scale violations across src/components/ui/** and ui-primitives.css", () => {
      const files = [
        ...listFilesRecursive(UI_DIR_PATH).filter((f) => /\.(ts|tsx|css)$/.test(f)),
        ...(fs.existsSync(UI_PRIMITIVES_CSS_PATH) ? [UI_PRIMITIVES_CSS_PATH] : []),
      ];

      expect(files.length).toBeGreaterThan(0);

      const allViolations = files.flatMap((file) =>
        scanRawTokenViolations(path.relative(ROOT_DIR, file), fs.readFileSync(file, "utf8")),
      );

      expect(allViolations).toEqual([]);
    });
  });
});
