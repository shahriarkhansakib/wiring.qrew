import { describe, expect, it } from "vitest";
import {
  clearAllMockParamsHref,
  getTopbarMockState,
  MOCK_DELAY_DEFAULT_MS,
  setMockErrorHref,
  toggleMockDelayHref,
  toggleMockEmptyHref,
} from "../topbar-mock-controls";

describe("topbar mock controls (src/components/shell/topbar-mock-controls.ts)", () => {
  describe("happy paths", () => {
    it("toggles mock_delay=1500 on and off while preserving unrelated query params", () => {
      const enabledHref = toggleMockDelayHref("/profile", "tab=appearance");
      expect(enabledHref).toBe(`/profile?tab=appearance&mock_delay=${MOCK_DELAY_DEFAULT_MS}`);

      const disabledHref = toggleMockDelayHref(
        "/profile",
        `tab=appearance&mock_delay=${MOCK_DELAY_DEFAULT_MS}`
      );
      expect(disabledHref).toBe("/profile?tab=appearance");
    });

    it("toggles mock_empty=1 on and off while preserving unrelated query params", () => {
      const enabledHref = toggleMockEmptyHref("/platform/tenants", "ws=platform");
      expect(enabledHref).toBe("/platform/tenants?ws=platform&mock_empty=1");

      const disabledHref = toggleMockEmptyHref("/platform/tenants", "ws=platform&mock_empty=1");
      expect(disabledHref).toBe("/platform/tenants?ws=platform");
    });

    it("sets 500, 403, and 500×1 error presets while preserving unrelated params", () => {
      expect(setMockErrorHref("/platform/tenants", "tab=overview", "500")).toBe(
        "/platform/tenants?tab=overview&mock_error=500"
      );
      expect(setMockErrorHref("/platform/tenants", "tab=overview", "403")).toBe(
        "/platform/tenants?tab=overview&mock_error=403"
      );
      expect(setMockErrorHref("/platform/tenants", "tab=overview", "500-once")).toBe(
        "/platform/tenants?tab=overview&mock_error=500&mock_error_times=1"
      );
    });

    it("derives active pill and badge state accurately from parseMockControls", () => {
      const state = getTopbarMockState("?mock_delay=1500&mock_error=500&mock_error_times=1&mock_empty=1");
      expect(state.delayActive).toBe(true);
      expect(state.errorActive).toBe(true);
      expect(state.errorPreset).toBe("500-once");
      expect(state.errorBadgeLabel).toBe("500×1");
      expect(state.emptyActive).toBe(true);
      expect(state.activeCount).toBe(3);

      const state403 = getTopbarMockState("mock_error=403");
      expect(state403.errorActive).toBe(true);
      expect(state403.errorPreset).toBe("403");
      expect(state403.errorBadgeLabel).toBe("403");
      expect(state403.activeCount).toBe(1);
    });
  });

  describe("edge cases", () => {
    it("clears both mock_error and mock_error_times when clearing error or switching away from 500×1", () => {
      const cleared = setMockErrorHref(
        "/platform/tenants",
        "tab=overview&mock_error=500&mock_error_times=1",
        null
      );
      expect(cleared).toBe("/platform/tenants?tab=overview");

      const switched = setMockErrorHref(
        "/platform/tenants",
        "mock_error=500&mock_error_times=1",
        "403"
      );
      expect(switched).toBe("/platform/tenants?mock_error=403");
    });

    it("returns a clean pathname when the last query param is removed", () => {
      expect(toggleMockDelayHref("/platform/tenants", "mock_delay=1500")).toBe("/platform/tenants");
      expect(toggleMockEmptyHref("/platform/tenants", "mock_empty=true")).toBe("/platform/tenants");
    });

    it("clears all mock params at once while preserving unrelated query params", () => {
      const resetHref = clearAllMockParamsHref(
        "/profile",
        "tab=appearance&mock_delay=1500&mock_error=500&mock_error_times=1&mock_empty=1"
      );
      expect(resetHref).toBe("/profile?tab=appearance");
    });

    it("keeps manual non-preset injectable errors active with null preset", () => {
      const state = getTopbarMockState("?mock_error=404&mock_error_times=2");
      expect(state.errorActive).toBe(true);
      expect(state.errorPreset).toBeNull();
      expect(state.errorBadgeLabel).toBe("404");
      expect(state.activeCount).toBe(1);
    });
  });

  describe("error cases", () => {
    it("ignores invalid or unknown mock_delay and mock_error URL values without throwing", () => {
      const state = getTopbarMockState("?mock_delay=bad&mock_error=418&mock_empty=nope&tab=security");
      expect(state.delayActive).toBe(false);
      expect(state.errorActive).toBe(false);
      expect(state.errorPreset).toBeNull();
      expect(state.errorBadgeLabel).toBeNull();
      expect(state.emptyActive).toBe(false);
      expect(state.activeCount).toBe(0);
    });

    it("resets invalid mock values cleanly when toggled", () => {
      expect(toggleMockDelayHref("/platform/tenants", "mock_delay=-5")).toBe(
        `/platform/tenants?mock_delay=${MOCK_DELAY_DEFAULT_MS}`
      );
      expect(setMockErrorHref("/platform/tenants", "mock_error=999&mock_error_times=0", "500")).toBe(
        "/platform/tenants?mock_error=500"
      );
    });
  });
});
