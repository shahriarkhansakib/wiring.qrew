import { beforeEach, describe, expect, it } from "vitest";
import {
  NO_MOCK_CONTROLS,
  parseMockControls,
  resetInjectedErrorCount,
  takeInjectedError,
} from "../inject";

describe("mock controls (src/mocks/inject.ts)", () => {
  beforeEach(() => {
    resetInjectedErrorCount();
  });

  describe("happy paths", () => {
    it("reads delay, error, path, times and empty from the page query string", () => {
      expect(
        parseMockControls(
          "?mock_delay=1500&mock_error=403&mock_error_path=offices&mock_error_times=2&mock_empty=1&mock_images=off&mock_receipts=off"
        )
      ).toEqual({
        delayMs: 1500,
        errorStatus: 403,
        errorPath: "offices",
        errorTimes: 2,
        empty: true,
        imagesOff: true,
        receiptsOff: true,
      });
    });

    it("fails every matching request while mock_error is set", () => {
      const controls = parseMockControls("?mock_error=500");
      expect(takeInjectedError(controls, "/api/v1/platform/tenants")).toBe(500);
      expect(takeInjectedError(controls, "/api/v1/platform/tenants")).toBe(500);
    });
  });

  describe("edge cases", () => {
    it("has no controls for an empty query string", () => {
      expect(parseMockControls("")).toEqual(NO_MOCK_CONTROLS);
    });

    it("keeps product images on unless mock_images=off", () => {
      expect(parseMockControls("?mock_images=on").imagesOff).toBe(false);
      expect(parseMockControls("?mock_images=off").imagesOff).toBe(true);
    });

    it("caps the delay at 60 seconds", () => {
      expect(parseMockControls("?mock_delay=999999").delayMs).toBe(60_000);
    });

    it("stops failing after mock_error_times requests, so Retry recovers", () => {
      const controls = parseMockControls("?mock_error=500&mock_error_times=1");
      expect(takeInjectedError(controls, "/api/v1/platform/tenants")).toBe(500);
      expect(takeInjectedError(controls, "/api/v1/platform/tenants")).toBeNull();
    });

    it("only fails requests whose path contains mock_error_path", () => {
      const controls = parseMockControls("?mock_error=404&mock_error_path=offices");
      expect(takeInjectedError(controls, "/api/v1/platform/tenants")).toBeNull();
      expect(takeInjectedError(controls, "/api/v1/platform/tenants/x/offices")).toBe(404);
    });
  });

  describe("error cases", () => {
    it("ignores a status that cannot be injected", () => {
      expect(parseMockControls("?mock_error=418").errorStatus).toBeNull();
      expect(parseMockControls("?mock_error=abc").errorStatus).toBeNull();
    });

    it("ignores a negative or non-numeric delay", () => {
      expect(parseMockControls("?mock_delay=-5").delayMs).toBe(0);
      expect(parseMockControls("?mock_delay=1.5s").delayMs).toBe(0);
    });

    it("ignores mock_error_times of zero", () => {
      expect(parseMockControls("?mock_error=500&mock_error_times=0").errorTimes).toBeNull();
    });
  });
});
