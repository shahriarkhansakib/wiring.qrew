import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { scanRawTokenViolations } from "./design-token-scales.test";

const ROOT_DIR = path.resolve(process.cwd());

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
}

function readCss(relPath: string): string {
  return readText(relPath);
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function findColoredLeftBorderHighlights(css: string): string[] {
  const clean = stripCssComments(css);
  const hits: string[] = [];

  // Match thick (2px+, including fractional 3.5px) or colored left-border accents anywhere,
  // excluding the rotated checkbox tick border inside `.qrew-ui-checkbox::before`.
  const blocks = clean.split("}");
  for (const block of blocks) {
    if (block.includes(".qrew-ui-checkbox::before")) continue;
    const thickLeft = block.match(
      /border-left\s*:\s*(?:[2-9](?:\.\d+)?|\d{2,}(?:\.\d+)?)px\s+solid[^;]+;/gi,
    );
    if (thickLeft) {
      hits.push(...thickLeft.map((m) => m.trim()));
    }
    const coloredLeft = block.match(
      /border-left(?:-color)?\s*:[^;]*(?:#[0-9a-fA-F]{3,8}|var\(--(?:accent|focus|status|brand)[^)]*\))[^;]*;/gi,
    );
    if (coloredLeft) {
      hits.push(...coloredLeft.map((m) => m.trim()));
    }
  }
  return Array.from(new Set(hits));
}

describe("App Shell, border uniformity, and primitive size motion standards", () => {
  describe("happy paths", () => {
    it("opts :root into interpolate-size: allow-keywords in tokens.css", () => {
      const tokensCss = readCss("src/styles/tokens.css");
      expect(tokensCss).toMatch(/interpolate-size:\s*allow-keywords;/);
    });

    it("defines smooth tokenized size transitions on resizable UI primitives", () => {
      const primitivesCss = readCss("src/styles/ui-primitives.css");
      expect(primitivesCss).toContain("max-width var(--motion-duration-overlay)");
      expect(primitivesCss).toContain("block-size var(--motion-duration-base)");
      expect(scanRawTokenViolations("src/styles/ui-primitives.css", primitivesCss)).toEqual([]);
    });

    it("keeps sidebar nav dimensions uniform across expanded and collapsed states with no fadeIn page animations", () => {
      const shellCss = readCss("src/styles/shell.css");
      const uiComponentsCss = readCss("src/styles/ui-components.css");

      expect(shellCss).toContain("height: var(--control-h-lg);");
      expect(shellCss).not.toMatch(/z-index:\s*\d+/);
      expect(uiComponentsCss).not.toContain("@keyframes fadeIn");
      expect(uiComponentsCss).not.toContain("animation: fadeIn");
    });

    it("synchronizes sidebar collapse motion on --motion-duration-slow and exposes collapsed indicators and floating tooltips", () => {
      const shellCss = readCss("src/styles/shell.css");
      const sidebarTsx = readText("src/components/shell/Sidebar.tsx");

      expect(shellCss).toMatch(/\.sidebar\s*\{[\s\S]*?z-index:\s*var\(--z-drawer\);[\s\S]*?width var\(--motion-duration-slow\) var\(--motion-ease-emphasized\)/);
      expect(shellCss).toMatch(/\.brand-info\s*\{[\s\S]*?opacity var\(--motion-duration-slow\) var\(--motion-ease-emphasized\)/);
      expect(shellCss).toMatch(/\.nav-label\s*\{[\s\S]*?opacity var\(--motion-duration-slow\) var\(--motion-ease-emphasized\)/);
      expect(shellCss).toMatch(/\.sidebar-context-expanded\s*\{[\s\S]*?opacity var\(--motion-duration-slow\) var\(--motion-ease-emphasized\)/);
      expect(shellCss).toMatch(/\.sidebar-identity-expanded\s*\{[\s\S]*?opacity var\(--motion-duration-slow\) var\(--motion-ease-emphasized\)/);
      expect(shellCss).toMatch(/\.sidebar-collapsed-tooltip\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?z-index:\s*var\(--z-tooltip\);/);

      expect(sidebarTsx).toContain("sidebar-context-indicator");
      expect(sidebarTsx).toContain("sidebar-identity-indicator");
      expect(sidebarTsx).toContain("sidebar-collapsed-tooltip");
    });
  });

  describe("edge cases", () => {
    it("hides collapsed tooltips inside mobile drawer media queries and disables floating tooltip animation under reduced motion", () => {
      const shellCss = readCss("src/styles/shell.css");
      const mobileBlock = shellCss.slice(shellCss.indexOf("@media (max-width: 768px)"));
      const reducedBlock = shellCss.slice(shellCss.indexOf("@media (prefers-reduced-motion: reduce)"));

      expect(mobileBlock).toContain(".sidebar-collapsed-tooltip");
      expect(mobileBlock).toContain(".sidebar-context-indicator");
      expect(mobileBlock).toContain(".sidebar-identity-indicator");
      expect(reducedBlock).toContain(".sidebar-collapsed-tooltip");
      expect(reducedBlock).toContain(".sidebar-context-expanded");
      expect(reducedBlock).toContain(".sidebar-identity-expanded");
    });

    it("disables primitive size transitions under prefers-reduced-motion: reduce", () => {
      const primitivesCss = readCss("src/styles/ui-primitives.css");
      const reducedBlock = primitivesCss.slice(
        primitivesCss.indexOf("@media (prefers-reduced-motion: reduce)"),
      );

      expect(reducedBlock).toContain(".qrew-ui-card");
      expect(reducedBlock).toContain(".qrew-ui-badge");
      expect(reducedBlock).toContain(".qrew-ui-alert");
      expect(reducedBlock).toContain(".qrew-ui-modal");
      expect(reducedBlock).toContain("transition: none;");
    });

    it("keeps desktop sidebar width transitions disabled while dragging (.is-resizing)", () => {
      const shellCss = readCss("src/styles/shell.css");
      expect(shellCss).toMatch(/body\.is-resizing\s+\.sidebar[\s\S]*transition:\s*none;/);
    });
  });

  describe("error cases", () => {
    it("contains zero colored/thick left-border accent bars across shell, components, and primitives CSS", () => {
      for (const file of [
        "src/styles/shell.css",
        "src/styles/components.css",
        "src/styles/ui-primitives.css",
      ]) {
        expect(findColoredLeftBorderHighlights(readCss(file))).toEqual([]);
      }
    });

    it("flags a simulated colored left-border accent bar if reintroduced", () => {
      const badCss = ".nav-item.active { border-left: 3.5px solid var(--focus-ring); }";
      expect(findColoredLeftBorderHighlights(badCss)).toEqual([
        "border-left: 3.5px solid var(--focus-ring);",
      ]);
    });
  });
});
