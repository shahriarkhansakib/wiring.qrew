import { describe, expect, it } from "vitest";
import type { PaymentDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { paymentColumns } from "../OfficeFileLinkedRecords";

function amountOf(currency: string): unknown {
  const column = paymentColumns.find((c) => c.key === "amount");
  return column?.render({ amountMinor: 125_000, currency } as PaymentDto, { highlight: (text) => text });
}

describe("payments linked to a file", () => {
  describe("happy paths", () => {
    it("prints a payment in its own currency", () => {
      expect(amountOf("USD")).toBe(formatMoney(125_000, "USD"));
      expect(amountOf("BDT")).toBe(formatMoney(125_000, "BDT"));
      expect(amountOf("USD")).not.toBe(amountOf("BDT"));
    });
  });

  describe("edge cases", () => {
    it("follows the minor unit of the currency", () => {
      expect(amountOf("JPY")).toBe(formatMoney(125_000, "JPY"));
    });
  });
});
