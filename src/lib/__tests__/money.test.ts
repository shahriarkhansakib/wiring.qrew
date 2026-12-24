import { describe, expect, it } from "vitest";
import { CURRENCY_CODES, CurrencyCodeSchema } from "@/contracts";
import {
  currencyExponent,
  formatMoney,
  formatMoneyOrNeutral,
  formatStorePrice,
  majorNumberToMinor,
  minorToInputValue,
  minorToMajorNumber,
  minorToMajorString,
  parseMajorInput,
} from "../money";

describe("money helpers", () => {
  describe("happy paths", () => {
    it("converts minor units to a major decimal string per currency exponent", () => {
      expect(minorToMajorString(1234, "USD")).toBe("12.34");
      expect(minorToMajorString(2_500_000, "BDT")).toBe("25000.00");
      expect(minorToMajorString(1200, "JPY")).toBe("1200");
      expect(minorToMajorString(5, "KWD")).toBe("0.005");
      expect(minorToMajorNumber(1999, "USD")).toBe(19.99);
    });

    it("parses typed prices into integer minor units", () => {
      expect(parseMajorInput("249", "USD")).toEqual({ ok: true, minor: 24_900 });
      expect(parseMajorInput("249.5", "USD")).toEqual({ ok: true, minor: 24_950 });
      expect(parseMajorInput(" 1,250.00 ", "BDT")).toEqual({ ok: true, minor: 125_000 });
      expect(parseMajorInput("0", "USD")).toEqual({ ok: true, minor: 0 });
      expect(parseMajorInput("1.234", "KWD")).toEqual({ ok: true, minor: 1234 });
    });

    it("formats whole amounts without decimals and others with the currency precision", () => {
      expect(formatMoney(34_900, "USD")).toBe("$349");
      expect(formatMoney(1250, "USD")).toBe("$12.50");
      expect(formatMoney(2_500_000, "BDT")).toBe("৳25,000");
      expect(formatMoney(1999, "JPY")).toBe("¥1,999");
    });

    it("formats old-store major prices in the plan's currency, USD when unset", () => {
      expect(formatStorePrice(349, undefined)).toBe("$349");
      expect(formatStorePrice(25000, "BDT")).toBe("৳25,000");
    });
  });

  describe("edge cases", () => {
    it("converts store major numbers exactly, including classic float traps", () => {
      expect(majorNumberToMinor(0.1 + 0.2, "USD")).toBe(30);
      expect(majorNumberToMinor(19.99, "USD")).toBe(1999);
      expect(majorNumberToMinor(1.005, "KWD")).toBe(1005);
      expect(majorNumberToMinor(49, "JPY")).toBe(49);
    });

    it("turns negative, NaN or infinite store values into 0", () => {
      expect(majorNumberToMinor(-5, "USD")).toBe(0);
      expect(majorNumberToMinor(Number.NaN, "USD")).toBe(0);
      expect(majorNumberToMinor(Number.POSITIVE_INFINITY, "USD")).toBe(0);
    });

    it("shows minor units back in the input without trailing .00", () => {
      expect(minorToInputValue(24_900, "USD")).toBe("249");
      expect(minorToInputValue(24_950, "USD")).toBe("249.50");
      expect(minorToInputValue(0, "JPY")).toBe("0");
    });

    it("knows exponents for 0-, 2- and 3-decimal currencies and accepts only listed codes", () => {
      expect([currencyExponent("JPY"), currencyExponent("BDT"), currencyExponent("BHD")]).toEqual([0, 2, 3]);
      expect(CURRENCY_CODES).toContain("BDT");
      for (const code of CURRENCY_CODES) expect(CurrencyCodeSchema.safeParse(code).success).toBe(true);
    });

    it("formats with currency when present and neutrally when currency is missing", () => {
      expect(formatMoneyOrNeutral(125000, "BDT")).toBe("৳1,250");
      expect(formatMoneyOrNeutral(125000, null)).toBe("1,250");
      expect(formatMoneyOrNeutral(1255, undefined)).toBe("12.55");
    });
  });

  describe("error cases", () => {
    it("rejects more decimals than the currency has", () => {
      expect(parseMajorInput("12.345", "USD")).toEqual({
        ok: false,
        message: "USD has at most 2 decimal places",
      });
      expect(parseMajorInput("12.5", "JPY")).toEqual({ ok: false, message: "JPY has no decimal places" });
    });

    it.each(["", "  ", "-5", "abc", "1e3", "12..5", "1,2,3", "12,50"])("rejects %j", (input) => {
      expect(parseMajorInput(input, "USD").ok).toBe(false);
    });

    it("rejects amounts beyond a safe integer or the API maximum", () => {
      expect(parseMajorInput("999999999999999999", "USD").ok).toBe(false);
      expect(parseMajorInput("10000000000", "USD")).toEqual({ ok: true, minor: 1_000_000_000_000 });
      expect(parseMajorInput("10000000000.01", "USD").ok).toBe(false);
    });

    it("uses 'amount' wording when noun='amount' and keeps 'price' by default", () => {
      expect(parseMajorInput("", "USD")).toEqual({ ok: false, message: "Enter a price" });
      expect(parseMajorInput("", "USD", { noun: "amount" })).toEqual({
        ok: false,
        message: "Enter an amount",
      });
      expect(parseMajorInput("10000000000.01", "USD")).toEqual({
        ok: false,
        message: "This price is too large",
      });
      expect(parseMajorInput("10000000000.01", "USD", { noun: "amount" })).toEqual({
        ok: false,
        message: "This amount is too large",
      });
    });

    it("rejects unknown and withdrawn currency codes", () => {
      for (const code of ["XYZ", "ANG", "HRK", "usd", "US"]) {
        expect(CurrencyCodeSchema.safeParse(code).success).toBe(false);
      }
    });
  });
});
