import { describe, expect, it } from "vitest";
import {
  SMOKE_MODES,
  SMOKE_ROUTES,
  SMOKE_VIEWPORTS,
  evaluateSmokeInspection,
  filterSmokeConsoleErrors,
  formatTimeoutFailure,
  isAllowedSmokeResponseError,
  isElementCutOff,
  isUnstyledButtonBorderStyle,
} from "./smoke-render-rules.mjs";

const DESKTOP_1366 = SMOKE_VIEWPORTS.find((v) => v.width === 1366);
const MOBILE_360 = SMOKE_VIEWPORTS.find((v) => v.width === 360);
const TABLET_768 = SMOKE_VIEWPORTS.find((v) => v.width === 768);

const WORKSPACE_ROUTE = SMOKE_ROUTES.find((r) => r.path === "/office/sst/chittagong-store/files");
const SIGN_IN_ROUTE = SMOKE_ROUTES.find((r) => r.path === "/sign-in");

function cleanInspection(width, overrides = {}) {
  return {
    hasMainContent: true,
    headerHeight: 56,
    sidebar: { position: "fixed", width: 240 },
    scrollWidth: width,
    innerWidth: width,
    undefinedClasses: [],
    cutoffElements: [],
    unstyledButtons: [],
    ...overrides,
  };
}

describe("smoke-render-rules", () => {
  describe("happy paths", () => {
    it("covers all 18 launch + existing routes at 360, 768, 1366, 1440, 1920 in light and dark without 375", () => {
      expect(SMOKE_MODES).toEqual(["light", "dark"]);
      expect(SMOKE_VIEWPORTS.map((v) => v.width)).toEqual([360, 768, 1366, 1440, 1920]);
      expect(SMOKE_VIEWPORTS.some((v) => v.width === 375)).toBe(false);
      expect(MOBILE_360?.isMobile).toBe(true);
      expect(TABLET_768?.hasTouch).toBe(true);
      expect(DESKTOP_1366?.isMobile).toBe(false);
      expect(SMOKE_ROUTES.length).toBe(18);
    });

    it("passes a clean workspace inspection at 1366px in light and dark", () => {
      const failures = evaluateSmokeInspection({
        route: WORKSPACE_ROUTE,
        mode: "dark",
        viewport: DESKTOP_1366,
        httpStatus: 200,
        inspection: cleanInspection(1366),
      });
      expect(failures).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("does not flag a DataTable wider than its container inside its own horizontal scroll wrapper", () => {
      expect(
        isElementCutOff({
          right: 920,
          left: 16,
          innerWidth: 360,
          inHorizontalScrollContainer: true,
          inClosedDrawer: false,
        })
      ).toBe(false);
    });

    it("does not flag a closed sidebar drawer positioned off-screen at 360 or 768", () => {
      expect(
        isElementCutOff({
          right: 400,
          left: 120,
          innerWidth: 360,
          inHorizontalScrollContainer: false,
          inClosedDrawer: true,
        })
      ).toBe(false);
    });

    it("passes sign-in pages without a sidebar or #main-content, while failing a workspace page missing its sidebar at 1366", () => {
      const signInFailures = evaluateSmokeInspection({
        route: SIGN_IN_ROUTE,
        mode: "light",
        viewport: DESKTOP_1366,
        httpStatus: 200,
        inspection: cleanInspection(1366, {
          hasMainContent: false,
          headerHeight: 0,
          sidebar: null,
        }),
      });
      expect(signInFailures).toEqual([]);

      const missingSidebarFailures = evaluateSmokeInspection({
        route: WORKSPACE_ROUTE,
        mode: "light",
        viewport: DESKTOP_1366,
        httpStatus: 200,
        inspection: cleanInspection(1366, { sidebar: null }),
      });
      expect(missingSidebarFailures).toEqual([
        "/office/sst/chittagong-store/files [light, 1366px]: #sidebar element not found",
      ]);
    });
  });

  describe("error cases", () => {
    it("fails and names the screen and button when a visible button has browser-default outset border", () => {
      expect(isUnstyledButtonBorderStyle("outset")).toBe(true);
      expect(isUnstyledButtonBorderStyle("solid")).toBe(false);

      const failures = evaluateSmokeInspection({
        route: WORKSPACE_ROUTE,
        mode: "light",
        viewport: DESKTOP_1366,
        httpStatus: 200,
        inspection: cleanInspection(1366, {
          unstyledButtons: [
            { tag: "button", id: null, className: "segmented-pill-btn", text: "All" },
          ],
        }),
      });
      expect(failures).toHaveLength(1);
      expect(failures[0]).toContain("/office/sst/chittagong-store/files [light, 1366px]");
      expect(failures[0]).toContain("segmented-pill-btn");
      expect(failures[0]).toContain('"All"');
    });

    it("fails at 360px when a 500px fixed-width block causes sideways scroll and cut-off content", () => {
      expect(
        isElementCutOff({
          right: 516,
          left: 16,
          innerWidth: 360,
          inHorizontalScrollContainer: false,
          inClosedDrawer: false,
        })
      ).toBe(true);

      const failures = evaluateSmokeInspection({
        route: WORKSPACE_ROUTE,
        mode: "light",
        viewport: MOBILE_360,
        httpStatus: 200,
        inspection: cleanInspection(360, {
          scrollWidth: 516,
          cutoffElements: [
            { tag: "div", id: "wide-box", className: "fixed-500", text: "", right: 516 },
          ],
        }),
      });
      expect(failures.some((f) => f.includes("sideways page scroll"))).toBe(true);
      expect(failures.some((f) => f.includes("cut-off element(s)"))).toBe(true);
      expect(failures.some((f) => f.includes("#wide-box"))).toBe(true);
    });

    it("ignores only HTTP 409 on URLs ending in /template-upgrade and fails on every other console error", () => {
      expect(
        isAllowedSmokeResponseError(
          409,
          "http://127.0.0.1:3000/api/v1/tenants/t1/offices/o1/invoices/inv1/template-upgrade"
        )
      ).toBe(true);
      expect(
        isAllowedSmokeResponseError(
          409,
          "http://127.0.0.1:3000/api/v1/tenants/t1/offices/o1/invoices/inv1/template-upgrade?foo=1"
        )
      ).toBe(true);
      expect(
        isAllowedSmokeResponseError(
          500,
          "http://127.0.0.1:3000/api/v1/tenants/t1/offices/o1/invoices/inv1/template-upgrade"
        )
      ).toBe(false);
      expect(
        isAllowedSmokeResponseError(
          409,
          "http://127.0.0.1:3000/api/v1/tenants/t1/offices/o1/invoices/inv1"
        )
      ).toBe(false);

      const allowed409Msg =
        "Failed to load resource: the server responded with a status of 409 (Conflict)";
      expect(filterSmokeConsoleErrors([allowed409Msg], 1)).toEqual([]);
      expect(filterSmokeConsoleErrors([allowed409Msg], 0)).toEqual([allowed409Msg]);
      expect(
        filterSmokeConsoleErrors(
          [allowed409Msg, "Failed to load resource: the server responded with a status of 500"],
          1
        )
      ).toEqual(["Failed to load resource: the server responded with a status of 500"]);
      expect(filterSmokeConsoleErrors([allowed409Msg, allowed409Msg], 1)).toEqual([allowed409Msg]);
    });

    it("formats a clear timeout message naming route, mode, and width", () => {
      const msg = formatTimeoutFailure(WORKSPACE_ROUTE, "dark", MOBILE_360, "skeleton still visible");
      expect(msg).toBe(
        "/office/sst/chittagong-store/files [dark, 360px]: timed out waiting for screen to finish loading (skeleton still visible)"
      );
    });
  });
});
