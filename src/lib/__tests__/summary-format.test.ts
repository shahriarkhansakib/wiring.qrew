import { describe, expect, it } from "vitest";
import { formatIsoDateShort, formatTodayInTimeZone } from "../summary-format";

describe("summary-format", () => {
  describe("happy paths", () => {
    it("formats today in the given IANA time zone", () => {
      const fixed = new Date("2026-12-16T20:00:00.000Z"); // 2026-12-17 02:00 in Asia/Dhaka (+06:00)
      expect(formatTodayInTimeZone("Asia/Dhaka", fixed)).toBe("Dec 17");
      expect(formatTodayInTimeZone("UTC", fixed)).toBe("Dec 16");
    });

    it("formats ISO dates as YYYY-MM-DD", () => {
      expect(formatIsoDateShort("2026-10-05T12:34:56.000Z")).toBe("2026-10-05");
    });
  });

  describe("edge cases", () => {
    it("handles empty or short date strings", () => {
      expect(formatIsoDateShort("")).toBe("—");
      expect(formatIsoDateShort("2026")).toBe("2026");
    });
  });

  describe("error cases", () => {
    it("falls back to UTC when timeZone is invalid", () => {
      const fixed = new Date("2026-12-16T20:00:00.000Z");
      expect(formatTodayInTimeZone("Invalid/Zone", fixed)).toBe("Dec 16");
    });
  });
});
