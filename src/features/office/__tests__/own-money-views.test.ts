import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, officeKeys } from "@/api";
import type { RequisitionDto, WalletDto } from "@/contracts";
import { OfficeExpensesView } from "../financials/OfficeExpensesView";
import { OfficeWalletsView } from "../financials/OfficeWalletsView";
import { WalletStatementTable } from "../financials/OfficeWalletStatementDrawer";
import { ApproveRequisitionModal } from "../requisitions/OfficeRequisitionModals";
import { OfficeRequisitionsView } from "../requisitions/OfficeRequisitionsView";
import { requisitionFlags } from "../requisitions/RequisitionFlags";
import { nextApprovalStep } from "../requisitions/useApproveRequisition";

const denied = new Set<string>();

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: (permission: string) => ({ allowed: !denied.has(permission) }),
}));

const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a50";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a60";
const ME = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a61";
const BOSS = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a62";
const PAGE = { page: 1, pageSize: 25 };
const DECIDE = ["approve", "reject", "disburse"].map((action) => `office.requisition.${action}`);
const SCOPE = { tenantId: TENANT_ID, officeId: OFFICE_ID };

const wallet: WalletDto = {
  id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a67",
  ownerMembershipId: ME,
  name: "Nusrat",
  balanceMinor: 12345,
  createdAt: "2026-12-03T08:00:00.000Z",
};
const requisition: RequisitionDto = {
  id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a65",
  number: "REQ-0001",
  walletId: wallet.id,
  fileId: null,
  requestedBy: ME,
  requestedAmountMinor: 10000,
  approvedAmountMinor: 15000,
  purpose: "Port clearance",
  status: "disbursed",
  decisions: [
    { step: 1, decision: "approve", decidedBy: ME, reason: null, createdAt: wallet.createdAt },
  ],
  disbursedBy: ME,
  disbursedAt: wallet.createdAt,
  createdAt: wallet.createdAt,
};

function clientWith(wallets: WalletDto[], requisitions: RequisitionDto[] = []) {
  const client = new QueryClient();
  const page = <T,>(items: T[]) => ({
    items,
    meta: { ...PAGE, totalItems: items.length, totalPages: items.length ? 1 : 0 },
  });
  client.setQueryData(officeKeys.wallets.list(TENANT_ID, OFFICE_ID, PAGE), page(wallets));
  client.setQueryData(officeKeys.requisitions.list(TENANT_ID, OFFICE_ID, PAGE), page(requisitions));
  client.setQueryData(officeKeys.expenses.list(TENANT_ID, OFFICE_ID, PAGE), page([]));
  return client;
}

function render(client: QueryClient, view: React.FunctionComponent<typeof SCOPE>) {
  return renderToStaticMarkup(
    React.createElement(QueryClientProvider, { client }, React.createElement(view, SCOPE))
  );
}

describe("own money views", () => {
  beforeEach(() => denied.clear());

  describe("happy paths", () => {
    it("opens a staff member's wallet with its balance and statement, not a list of people", () => {
      denied.add("office.wallet.read_all");
      const html = render(clientWith([wallet]), OfficeWalletsView);
      expect(html).toContain("My Wallet");
      expect(html).toContain("Balance");
      expect(html).toContain("Wallet statement transactions");
      expect(html).not.toContain("Staff Wallets");
    });

    it("keeps the list of people for someone who sees everyone", () => {
      const html = render(clientWith([wallet]), OfficeWalletsView);
      expect(html).toContain("Staff Wallets");
      expect(html).toContain("Nusrat");
      expect(html).not.toContain("My Wallet");
    });

    it("names every flag Qrew sent", () => {
      const flagged = { ...requisition, decidedByRequester: true, approvedAboveRequest: true };
      expect(requisitionFlags(flagged)).toEqual([
        "Approved by requester",
        "Paid out by requester",
        "Approved above request",
      ]);
      const html = render(clientWith([], [flagged]), OfficeRequisitionsView);
      expect(html).toContain("Approved above request");
    });
  });

  describe("edge cases", () => {
    it("tells someone without a wallet how to get one", () => {
      denied.add("office.wallet.read_all");
      const html = render(clientWith([]), OfficeWalletsView);
      // React escapes the apostrophe.
      expect(html).toContain("have a wallet yet");
      expect(html).toContain("first requisition or expense");
    });

    it("drops the requester column only for someone who can't decide on requests either", () => {
      denied.add("office.requisition.read_all");
      const approver = render(clientWith([], [requisition]), OfficeRequisitionsView);
      expect(approver).toContain("Requester");
      for (const key of DECIDE) denied.add(key);
      const staff = render(clientWith([], [requisition]), OfficeRequisitionsView);
      expect(staff).toContain("My Requisitions");
      expect(staff).not.toContain("Requester");
    });

    it("calls the expenses page mine when it is", () => {
      denied.add("office.expense.read_all");
      expect(render(clientWith([]), OfficeExpensesView)).toContain("My Expenses");
    });

    it("shows no flag without Qrew's answer, and names only what the requester did", () => {
      expect(requisitionFlags(requisition)).toEqual([]);
      expect(
        requisitionFlags({ ...requisition, decidedByRequester: true, disbursedBy: BOSS })
      ).toEqual(["Approved by requester"]);
      expect(
        requisitionFlags({ ...requisition, decidedByRequester: false, approvedAboveRequest: false })
      ).toEqual([]);
    });

    it("asks in the approve dialog, with both amounts, and keeps what was typed", () => {
      const props = {
        target: requisition,
        officeCurrency: "BDT" as const,
        currencyReady: true,
        approvedAmountInput: "150.00",
        onApprovedAmountChange: () => {},
        note: "",
        onNoteChange: () => {},
        amountError: null,
        approveError: null,
        onClose: () => {},
        onSubmit: () => {},
        isPending: false,
      };
      const html = (aboveRequestMinor: number | null) =>
        renderToStaticMarkup(
          React.createElement(ApproveRequisitionModal, { ...props, aboveRequestMinor })
        );
      const asked = html(15000);
      expect(asked).toMatch(/You are approving \S+150\S*, but \S+100\S* was requested/);
      expect(asked).toContain('value="150.00"');
      expect(asked).not.toContain("Confirm Approve");
      expect(html(null)).toContain("Confirm Approve");
    });

    it("asks once per amount above the request, then sends it", () => {
      const press = (amountInput: string, asked: string | null, waited = 5000) => {
        const now = 1_000_000;
        const question = asked === null ? null : { minor: Number(asked) * 100, askedAt: now - waited };
        return nextApprovalStep({ target: requisition, amountInput, currency: "BDT", question, now });
      };
      expect(press("150", null)).toMatchObject({ step: "ask", question: { minor: 15000 } });
      expect(press("150", "150")).toEqual({ step: "send", approvedAmountMinor: 15000 });
      expect(press("160", "150")).toMatchObject({ step: "ask", question: { minor: 16000 } });
      expect(press("150", "150", 200)).toMatchObject({ step: "ask" });
      expect(press("100", null)).toEqual({ step: "send", approvedAmountMinor: 10000 });
      expect(press("", null)).toEqual({ step: "send", approvedAmountMinor: undefined });
      expect(press("0", null)).toMatchObject({ step: "error" });
    });
  });

  describe("error cases", () => {
    it("shows the error state for a wallet that can't be opened", () => {
      const error = new ApiError({
        status: 404,
        code: "WALLET_NOT_FOUND",
        message: "Wallet not found",
      });
      const html = renderToStaticMarkup(
        React.createElement(WalletStatementTable, {
          officeCurrency: "BDT",
          items: [],
          meta: undefined,
          page: 1,
          onPageChange: () => {},
          isPending: false,
          isError: true,
          error,
          onRetry: () => {},
        })
      );
      expect(html).toContain("Wallet not found");
    });

  });
});
