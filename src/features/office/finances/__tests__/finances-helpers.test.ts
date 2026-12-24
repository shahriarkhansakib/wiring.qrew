import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import {
  currencyChoices,
  currencyOptions,
  formatLedgerKind,
  formatPaymentStatus,
  formatSignedBalance,
  formatSignedEntryAmount,
  knownCurrency,
  ledgerCurrency,
  mapFinancesApiError,
  parseAdjustmentAmountInput,
  parsePaymentAmountInput,
  validateDateRange,
} from "../finances-helpers";

describe("finances-helpers", () => {
  describe("happy paths", () => {
    it("lists each currency once, the office's first", () => {
      const usd = { currency: "USD" };
      expect(currencyChoices("BDT", [usd, { currency: "BDT" }], [usd, { currency: "AED" }])).toEqual(
        ["BDT", "AED", "USD"],
      );
      expect(currencyChoices(null, [])).toEqual([]);
    });

    it("always offers the currency a form starts in", () => {
      const codes = (starting: string) => currencyOptions(["BDT", "EUR"], starting).map((o) => o.value);
      expect(codes("BDT")).toEqual(["BDT", "EUR"]);
      expect(codes("USD")).toEqual(["BDT", "EUR", "USD"]);
    });

    it("opens a ledger where the client has a balance", () => {
      const balances = [{ currency: "USD", balanceMinor: 5, availableCreditMinor: 0 }];
      expect(ledgerCurrency({ balanceMinor: 0, balances }, "BDT")).toBe("USD");
      expect(ledgerCurrency({ balanceMinor: 9, balances }, "BDT")).toBe("BDT");
      expect(ledgerCurrency({ balanceMinor: 0, balances: [] }, "BDT")).toBe("BDT");
    });

    it("formats owed, credit, and settled balances in the office currency", () => {
      const owed = formatSignedBalance(12500, "USD");
      expect(owed.tone).toBe("owed");
      expect(owed.badgeLabel).toBe("Owed");
      expect(owed.display).toBe("$125");

      const credit = formatSignedBalance(-25050, "USD");
      expect(credit.tone).toBe("credit");
      expect(credit.badgeLabel).toBe("Credit");
      expect(credit.display).toBe("$250.50");

      const settled = formatSignedBalance(0, "USD");
      expect(settled.tone).toBe("settled");
      expect(settled.badgeLabel).toBe("Settled");
    });

    it("parses payment and adjustment amounts into integer minor units", () => {
      expect(parsePaymentAmountInput("150.25", "USD")).toEqual({ ok: true, minor: 15025 });
      expect(parseAdjustmentAmountInput("50", "charge", "USD")).toEqual({
        ok: true,
        minor: 5000,
      });
      expect(parseAdjustmentAmountInput("50", "credit", "USD")).toEqual({
        ok: true,
        minor: -5000,
      });
    });

    it("formats ledger entry kinds, signed amounts, and payment statuses", () => {
      expect(formatLedgerKind("payment_reversal")).toEqual({
        label: "Voided payment",
        variant: "danger",
      });
      expect(formatPaymentStatus("voided")).toEqual({ label: "Voided", variant: "danger" });
      expect(formatSignedEntryAmount(-9000, "USD")).toBe("-$90");
      expect(formatSignedEntryAmount(9000, "USD")).toBe("+$90");
    });
  });

  describe("edge cases", () => {
    it("validates date ranges when one or both bounds are empty or ordered", () => {
      expect(validateDateRange("", "")).toBeNull();
      expect(validateDateRange("2026-01-01", "")).toBeNull();
      expect(validateDateRange("2026-01-01", "2026-01-01")).toBeNull();
      expect(validateDateRange("2026-01-01", "2026-01-31")).toBeNull();
    });
  });

  describe("error cases", () => {
    it("ignores a currency in the address that does not exist", () => {
      expect(knownCurrency("USD")).toBe("USD");
      expect(knownCurrency("XX1")).toBeNull();
      expect(knownCurrency(null)).toBeNull();
    });

    it("rejects zero or negative payment/adjustment inputs and inverted date ranges", () => {
      expect(parsePaymentAmountInput("0", "USD").ok).toBe(false);
      expect(parseAdjustmentAmountInput("0", "credit", "USD").ok).toBe(false);
      expect(validateDateRange("2026-02-01", "2026-01-01")).toBe(
        "Start date cannot be after end date."
      );
    });

    it("maps 422 ApiError field details into inline field errors", () => {
      const err = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [{ field: "methodId", message: "Payment method is archived" }],
      });
      expect(mapFinancesApiError(err, "Fallback")).toEqual({
        formError: null,
        fieldErrors: { methodId: "Payment method is archived" },
      });
    });
  });
});
