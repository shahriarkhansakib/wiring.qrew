import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { InvoiceDocument } from "@/contracts/qrew1/invoices";
import { INVOICE_TEMPLATES_SEED } from "@/lib/seed/invoice-templates";
import { headerGroup, invalidFields, toPayload, withoutFields } from "../draft-state";
import {
  describeDifference,
  refusedFields,
  staleInvoiceTitle,
  type InvoiceDraft,
} from "../invoice-helpers";
import { inAppDestination } from "../leave-guard";

const CLIENT = "0195b000-0000-7000-8000-000000000001";

function draft(patch: Partial<InvoiceDraft> = {}): InvoiceDraft {
  return {
    document: INVOICE_TEMPLATES_SEED[0]!.document as InvoiceDocument,
    headerValues: {},
    clientId: null,
    recipientName: "Karim",
    issueDate: null,
    dueDate: null,
    paymentTerms: null,
    exchangeRate: "120",
    ...patch,
  };
}

const refusal = (field: string) =>
  new ApiError({
    status: 422,
    code: "VALIDATION_ERROR",
    message: "Request validation failed",
    details: [{ field, message: "No" }],
  });

const PAGE = "https://app.test/office/a/b/invoices/1";
const link = (href: string, extra = {}) => ({ href, target: "", download: false, ...extra });

describe("saving and leaving an invoice", () => {
  describe("happy paths", () => {
    it("sends a half-typed exchange rate complete", () => {
      const payload = toPayload(draft({ exchangeRate: "1." }));
      expect(payload.exchangeRate).toBe("1");
      expect(invalidFields(payload)).toEqual({});
    });

    it("shows names instead of tokens in a difference", () => {
      expect(
        describeDifference(
          { kind: "changed", before: "{{$tok:q}} * {{$tok:r}}", after: "{{$tok:q}}" },
          { q: "Quantity", r: "Rate" },
        ),
      ).toEqual({ before: "[Quantity] * [Rate]", after: "[Quantity]", note: null });
    });

    it("asks before a link to another page of the app", () => {
      expect(inAppDestination(link("https://app.test/office/a/b/invoices?x=1"), PAGE)).toBe(
        "/office/a/b/invoices?x=1",
      );
    });
  });

  describe("edge cases", () => {
    it("says so when only width or order changed", () => {
      const same = describeDifference({ kind: "changed", before: "Rate", after: "Rate" }, {});
      expect(same).toEqual({
        before: null,
        after: null,
        note: "Only the width, order or settings changed",
      });
    });

    it("puts a client and a typed recipient back together", () => {
      const saved = draft({ clientId: CLIENT, recipientName: null });
      const next = withoutFields(draft(), { recipientName: "No" }, saved);
      expect([next.clientId, next.recipientName]).toEqual([CLIENT, null]);
    });

    it("names the header cell being typed in", () => {
      expect(headerGroup({ a: "1", b: "2" }, { a: "1", b: "23" })).toBe("header:b");
    });

    it("lets new tabs, downloads, other sites and the same page through", () => {
      expect(inAppDestination(link("https://app.test/x", { target: "_blank" }), PAGE)).toBeNull();
      expect(inAppDestination(link("https://app.test/x", { download: true }), PAGE)).toBeNull();
      expect(inAppDestination(link("https://other.test/x"), PAGE)).toBeNull();
      expect(inAppDestination(link(`${PAGE}#top`), PAGE)).toBeNull();
    });
  });

  describe("error cases", () => {
    it("holds back only the field that is wrong", () => {
      const typed = draft({ exchangeRate: "abc", paymentTerms: "30 days" });
      const errors = invalidFields(toPayload(typed));
      expect(Object.keys(errors)).toEqual(["exchangeRate"]);
      const sent = withoutFields(typed, errors, draft());
      expect(sent.exchangeRate).toBe("120");
      expect(sent.paymentTerms).toBe("30 days");
    });

    it("tells a refused field from a refusal of something else", () => {
      expect(refusedFields(refusal("dueDate"))).toEqual({ dueDate: "No" });
      expect(refusedFields(refusal("rows.abc"))).toBeNull();
      expect(refusedFields(new Error("offline"))).toBeNull();
    });

    it("explains what happened to an invoice that can't be saved any more", () => {
      expect(staleInvoiceTitle("INVOICE_NOT_DRAFT")).toBe("This invoice is no longer a draft");
      expect(staleInvoiceTitle("VALIDATION_ERROR")).toBeNull();
      expect(staleInvoiceTitle(undefined)).toBeNull();
    });

    it("says an item is deleted when its name is gone", () => {
      expect(describeDifference({ kind: "removed", before: "{{$tok:x}}", after: null }, {}).before).toBe(
        "[deleted item]",
      );
    });
  });
});
