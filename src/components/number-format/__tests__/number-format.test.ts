import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  getAvailableNumberTokens,
  insertTokenAt,
  NumberFormatField,
  previewNextNumber,
  validateNumberFormatValue,
  type NumberFormatValue,
} from "../index";

const FIXED_DATE = new Date("2026-04-09T00:00:00.000Z");

describe("NumberFormatField & helpers", () => {
  describe("happy paths", () => {
    it("renders format, prefix, reset period, token buttons, and live preview", () => {
      const html = renderToStaticMarkup(
        React.createElement(NumberFormatField, {
          value: { format: "EXP-{YYYY}-{SEQ:4}", prefix: "", resetPeriod: "yearly" },
          defaultFormat: "EXP-{SEQ:4}",
          sampleDate: FIXED_DATE,
          onChange: () => undefined,
        })
      );
      expect(html).toContain("Number format");
      expect(html).toContain("Reset sequence");
      expect(html).toContain("Prefix (for {PREFIX})");
      expect(html).toContain("EXP-2026-0001");
      expect(html).toContain("{YYYY}");
      expect(html).toContain("{SEQ:4}");
      expect(html).not.toContain("{FILE_NO}");
    });

    it("exposes {FILE_NO} only when allowFileNo is true", () => {
      expect(getAvailableNumberTokens(false).map((t) => t.token)).not.toContain("{FILE_NO}");
      expect(getAvailableNumberTokens(true).map((t) => t.token)).toContain("{FILE_NO}");
      const preview = previewNextNumber(
        { format: "{FILE_NO}-{SEQ:2}", prefix: "", resetPeriod: "never" },
        "INV-{SEQ:4}",
        { allowFileNo: true, fileNo: "FILE-0007", seq: 3, now: FIXED_DATE }
      );
      expect(preview).toEqual({
        ok: true,
        preview: "FILE-0007-03",
        usingDefault: false,
        prefixUnused: false,
      });
    });

    it("inserts tokens at cursor selection and previews EXP-{YYYY}-{SEQ:4} with yearly reset", () => {
      expect(insertTokenAt("EXP--{SEQ:4}", "{YYYY}", { start: 4, end: 4 })).toEqual({
        value: "EXP-{YYYY}-{SEQ:4}",
        cursor: 10,
      });
      const value: NumberFormatValue = {
        format: "EXP-{YYYY}-{SEQ:4}",
        prefix: "",
        resetPeriod: "yearly",
      };
      expect(validateNumberFormatValue(value, "EXP-{SEQ:4}")).toEqual({});
      expect(previewNextNumber(value, "EXP-{SEQ:4}", { now: FIXED_DATE })).toEqual({
        ok: true,
        preview: "EXP-2026-0001",
        usingDefault: false,
        prefixUnused: false,
      });
    });
  });

  describe("edge cases", () => {
    it("falls back to default format when cleared, using prefixFallbackFormat only when configured", () => {
      const blank: NumberFormatValue = { format: "", prefix: "", resetPeriod: "never" };
      expect(validateNumberFormatValue(blank, "REQ-{SEQ:4}")).toEqual({});
      expect(previewNextNumber(blank, "REQ-{SEQ:4}", { now: FIXED_DATE })).toEqual({
        ok: true,
        preview: "REQ-0001",
        usingDefault: true,
        prefixUnused: false,
      });

      const withPrefix: NumberFormatValue = { format: "", prefix: "ABC", resetPeriod: "never" };
      // Files uses {PREFIX}-{SEQ:4} when only prefix is set
      expect(
        previewNextNumber(withPrefix, "FILE-{SEQ:4}", {
          prefixFallbackFormat: "{PREFIX}-{SEQ:4}",
          now: FIXED_DATE,
        })
      ).toEqual({
        ok: true,
        preview: "ABC-0001",
        usingDefault: true,
        prefixUnused: false,
      });

      // Wallets / expenses / finances keep their default and warn that {PREFIX} is needed
      expect(previewNextNumber(withPrefix, "REQ-{SEQ:4}", { now: FIXED_DATE })).toEqual({
        ok: true,
        preview: "REQ-0001",
        usingDefault: true,
        prefixUnused: true,
      });

      const html = renderToStaticMarkup(
        React.createElement(NumberFormatField, {
          value: withPrefix,
          defaultFormat: "REQ-{SEQ:4}",
          sampleDate: FIXED_DATE,
          onChange: () => undefined,
        })
      );
      expect(html).toContain("REQ-0001");
      expect(html).toContain("Add {PREFIX} to the format to include this prefix.");
    });

    it("appends token when no selection is provided and disables controls when read-only", () => {
      expect(insertTokenAt("MR-", "{SEQ:4}")).toEqual({ value: "MR-{SEQ:4}", cursor: 10 });
      const html = renderToStaticMarkup(
        React.createElement(NumberFormatField, {
          value: { format: "", prefix: "", resetPeriod: "never" },
          defaultFormat: "MR-{SEQ:4}",
          disabled: true,
          onChange: () => undefined,
        })
      );
      expect(html).toContain("disabled");
      expect(html).toContain("Default");
    });
  });

  describe("error cases", () => {
    it("flags missing {SEQ}, unknown tokens, disallowed {FILE_NO}, and incompatible reset periods", () => {
      expect(
        validateNumberFormatValue(
          { format: "EXP-{YYYY}", prefix: "", resetPeriod: "never" },
          "EXP-{SEQ:4}"
        ).format
      ).toContain("{SEQ}");

      expect(
        validateNumberFormatValue(
          { format: "EXP-{NOPE}-{SEQ:4}", prefix: "", resetPeriod: "never" },
          "EXP-{SEQ:4}"
        ).format
      ).toContain("Unknown token");

      expect(
        validateNumberFormatValue(
          { format: "{FILE_NO}-{SEQ:4}", prefix: "", resetPeriod: "never" },
          "EXP-{SEQ:4}",
          { allowFileNo: false }
        ).format
      ).toContain("{FILE_NO}");

      expect(
        validateNumberFormatValue(
          { format: "EXP-{SEQ:4}", prefix: "", resetPeriod: "yearly" },
          "EXP-{SEQ:4}"
        ).resetPeriod
      ).toContain("{YYYY}");

      expect(
        validateNumberFormatValue(
          { format: "EXP-{YYYY}-{SEQ:4}", prefix: "", resetPeriod: "monthly" },
          "EXP-{SEQ:4}"
        ).resetPeriod
      ).toContain("{MM}");

      expect(
        validateNumberFormatValue(
          { format: "EXP-{SEQ:4}", prefix: "BAD PREFIX!", resetPeriod: "never" },
          "EXP-{SEQ:4}"
        ).prefix
      ).toBeTruthy();
    });

    it("renders server 422 field errors on the matching controls", () => {
      const html = renderToStaticMarkup(
        React.createElement(NumberFormatField, {
          value: { format: "EXP-{YYYY}-{SEQ:4}", prefix: "", resetPeriod: "yearly" },
          defaultFormat: "EXP-{SEQ:4}",
          errors: { format: "Server rejected format", resetPeriod: "Server rejected reset" },
          onChange: () => undefined,
        })
      );
      expect(html).toContain("Server rejected format");
      expect(html).toContain("Server rejected reset");
    });
  });
});
