import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UuidV7Schema } from "@/contracts";
import { todayIsoDateInTimeZone } from "../summary-format";
import { useIdempotencyKey } from "../use-idempotency-key";

function Probe({ open, snapshot }: { open: boolean; snapshot?: unknown }) {
  const { key } = useIdempotencyKey(open, snapshot);
  return React.createElement("span", { "data-key": key }, key);
}

describe("useIdempotencyKey & office date", () => {
  describe("happy paths", () => {
    it("generates a valid UUIDv7 key when a form renders", () => {
      const html = renderToStaticMarkup(
        React.createElement(Probe, { open: true, snapshot: { amount: "100" } })
      );
      const match = /data-key="([^"]+)"/.exec(html);
      expect(match?.[1]).toBeTruthy();
      expect(UuidV7Schema.safeParse(match![1]).success).toBe(true);
    });

    it("formats todayIsoDateInTimeZone as YYYY-MM-DD", () => {
      const fixed = new Date("2026-06-15T20:00:00.000Z");
      // 20:00 UTC is 02:00 next day in Asia/Dhaka (+06:00)
      expect(todayIsoDateInTimeZone("Asia/Dhaka", fixed)).toBe("2026-06-16");
      expect(todayIsoDateInTimeZone("UTC", fixed)).toBe("2026-06-15");
    });
  });

  describe("edge cases", () => {
    it("generates two distinct keys for two separately opened form instances", () => {
      const html1 = renderToStaticMarkup(
        React.createElement(Probe, { open: true, snapshot: { amount: "100" } })
      );
      const html2 = renderToStaticMarkup(
        React.createElement(Probe, { open: true, snapshot: { amount: "100" } })
      );
      const key1 = /data-key="([^"]+)"/.exec(html1)?.[1];
      const key2 = /data-key="([^"]+)"/.exec(html2)?.[1];
      expect(key1).toBeTruthy();
      expect(key2).toBeTruthy();
      expect(key1).not.toBe(key2);
    });
  });

  describe("error cases", () => {
    it("falls back cleanly when timeZone is invalid", () => {
      const fixed = new Date(2026, 2, 5, 12, 0, 0);
      expect(todayIsoDateInTimeZone("Invalid/Zone", fixed)).toBe("2026-03-05");
    });
  });
});
