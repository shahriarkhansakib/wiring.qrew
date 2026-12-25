import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isSidebarDrawer } from "../useSidebarDrawer";

const SHELL_DIR = path.resolve(__dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(SHELL_DIR, file), "utf8");

/** The body of the first `@media` block with this query. */
function mediaBlock(css: string, query: string): string {
  const start = css.indexOf(`@media (${query}) {`);
  if (start === -1) return "";
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i);
  }
  return "";
}

function stubWidth(width: number) {
  vi.stubGlobal("window", {
    matchMedia: (query: string) => {
      const min = Number(/min-width: (\d+)px/.exec(query)?.[1] ?? 0);
      return { matches: width >= min };
    },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("shell breakpoints", () => {
  describe("happy paths", () => {
    it("treats widths below 1024 as a drawer and 1024 up as a fixed sidebar", () => {
      for (const [width, drawer] of [[360, true], [768, true], [1023, true], [1024, false], [1366, false]] as const) {
        stubWidth(width);
        expect(isSidebarDrawer()).toBe(drawer);
      }
    });

    it("switches the sidebar, page margin and menu button at the same width", () => {
      expect(mediaBlock(read("Sidebar.module.css"), "max-width: 1023px")).toContain("translateX(-100%)");
      expect(mediaBlock(read("AppShell.module.css"), "max-width: 1023px")).toContain("margin-left: 0");
      expect(mediaBlock(read("Topbar.module.css"), "max-width: 1023px")).toContain(".mobileMenuBtn");
      expect(mediaBlock(read("SidebarPanels.module.css"), "max-width: 1023px")).not.toBe("");
    });
  });

  describe("edge cases", () => {
    it("is not a drawer while rendering on the server", () => {
      expect(isSidebarDrawer()).toBe(false);
    });

    it("hides the closed drawer from the keyboard and shows the open one", () => {
      const drawer = mediaBlock(read("Sidebar.module.css"), "max-width: 1023px");
      expect(drawer).toMatch(/\.sidebar\) \{[^}]*visibility: hidden/);
      expect(drawer).toMatch(/\.mobileOpen \{[^}]*visibility: visible/);
    });
  });

  describe("error cases", () => {
    it("leaves no shell file with a breakpoint in the baseline", () => {
      const baseline = JSON.parse(
        fs.readFileSync(path.resolve(SHELL_DIR, "../../../stylelint-baseline.json"), "utf8"),
      ) as Record<string, unknown>;
      expect(Object.keys(baseline).filter((file) => file.startsWith("src/components/shell/"))).toEqual([]);
    });
  });
});
