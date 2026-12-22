import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError, officeKeys } from "@/api";
import { MAX_EXPENSE_RECEIPTS, MAX_RECEIPT_BYTES, type ExpenseDto, type ReceiptDto } from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { buildExpenseColumns } from "../financials/office-expense-columns";
import { ExpenseReceiptsModal } from "../financials/ExpenseReceiptsModal";
import {
  checkReceiptFile,
  isSafeReceiptUrl,
  receiptErrorMessage,
} from "../financials/receipt-helpers";

const TENANT = uuidV7();
const OFFICE = uuidV7();
const expense: ExpenseDto = {
  id: uuidV7(),
  number: "EXP-0007",
  walletId: uuidV7(),
  categoryId: uuidV7(),
  categoryToken: "FUEL",
  categoryName: "Fuel",
  amountMinor: 100,
  description: "Diesel",
  spentOn: "2026-12-22",
  fileId: null,
  clientId: null,
  status: "recorded",
  voidReason: null,
  voidedAt: null,
  createdBy: null,
  createdAt: "2026-12-22T00:00:00.000Z",
};

function receipts(count: number): ReceiptDto[] {
  return Array.from({ length: count }, () => ({
    id: uuidV7(),
    expenseId: expense.id,
    contentType: "application/pdf",
    bytes: 2048,
    uploadedBy: null,
    createdAt: "2026-12-22T00:00:00.000Z",
  }));
}

function render(
  items: ReceiptDto[],
  props: Partial<React.ComponentProps<typeof ExpenseReceiptsModal>> = {}
): string {
  const client = new QueryClient();
  client.setQueryData(officeKeys.expenseReceipts.list(TENANT, OFFICE, expense.id), { items });
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(ExpenseReceiptsModal, {
        tenantId: TENANT,
        officeId: OFFICE,
        expense,
        justRecorded: false,
        canRead: true,
        canUpload: true,
        canDelete: true,
        onClose: () => {},
        ...props,
      })
    )
  );
}

function actionsFor(status: ExpenseDto["status"], canReadReceipts: boolean, offered = true) {
  const columns = buildExpenseColumns({
    officeCurrency: "USD",
    fileLabelById: new Map(),
    clientNameById: new Map(),
    canVoid: false,
    isVoidPending: false,
    onVoid: () => {},
    canReadReceipts,
    onReceipts: offered ? () => {} : undefined,
  });
  const actions = columns.find((c) => c.key === "actions")!;
  const row = { ...expense, status };
  return renderToStaticMarkup(
    React.createElement(React.Fragment, null, actions.render?.(row, {} as never))
  );
}

describe("expense receipts UI", () => {
  describe("happy paths", () => {
    it("lists receipts with Open, Delete and Attach", () => {
      const html = render(receipts(2));
      expect(html).toContain("Receipt 2 · PDF");
      expect(html).toContain("Open Receipt 1");
      expect(html).toContain("Delete Receipt 1");
      expect(html).toContain("Receipt file");
    });

    it("offers to skip right after recording", () => {
      const html = render([], { justRecorded: true });
      expect(html).toContain("Expense EXP-0007 recorded");
      expect(html).toContain("Skip for now");
    });
  });

  describe("edge cases", () => {
    it("shows a voided expense's receipts with no attach or delete", () => {
      const html = render(receipts(1), { expense: { ...expense, status: "voided" } });
      expect(html).toContain("Open Receipt 1");
      expect(html).not.toContain("Delete Receipt 1");
      expect(html).not.toContain("Receipt file");
    });

    it("offers Receipts only when there is something to do with them", () => {
      expect(actionsFor("recorded", false)).toContain("Receipts");
      expect(actionsFor("voided", true)).toContain("Receipts");
      expect(actionsFor("voided", false)).not.toContain("Receipts");
      expect(actionsFor("recorded", true, false)).not.toContain("Receipts");
    });

    it("disables Attach at the limit and says why", () => {
      const html = render(receipts(MAX_EXPENSE_RECEIPTS));
      expect(html).toContain("the most allowed");
    });

    it("shows no list to someone who can upload but not read", () => {
      const html = render(receipts(1), { canRead: false, canDelete: false });
      expect(html).not.toContain("Receipt 1");
      expect(html).toContain("Receipt file");
    });
  });

  describe("error cases", () => {
    it("refuses a wrong type and an oversized file before the upload", () => {
      expect(checkReceiptFile({ type: "text/plain", size: 1 })).toContain("not accepted");
      expect(checkReceiptFile({ type: "image/png", size: MAX_RECEIPT_BYTES + 1 })).toContain(
        "at most 10 MB"
      );
      expect(checkReceiptFile({ type: "image/png", size: MAX_RECEIPT_BYTES })).toBeNull();
    });

    it.each([
      [415, "RECEIPT_TYPE_UNSUPPORTED", "not accepted"],
      [413, "PAYLOAD_TOO_LARGE", "at most 10 MB"],
      [409, "RECEIPT_LIMIT_REACHED", "the most allowed"],
      [409, "EXPENSE_VOIDED", "voided"],
      [422, "RECEIPT_CONTENT_MISMATCH", "do not match"],
      [503, "RECEIPTS_NOT_CONFIGURED", "not set up yet"],
    ])("explains %i %s", (status, code, text) => {
      expect(receiptErrorMessage(new ApiError({ status, code, message: "raw" }))).toContain(text);
    });

    it("opens only safe links", () => {
      expect(isSafeReceiptUrl("https://r2.example/x")).toBe(true);
      expect(isSafeReceiptUrl("javascript:alert(1)")).toBe(false);
      expect(isSafeReceiptUrl("http://evil.example/x")).toBe(false);
    });
  });
});
