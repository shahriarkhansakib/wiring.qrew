import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { officeKeys } from "@/api";
import type { ExpenseDto, RequisitionDto, WalletDto } from "@/contracts";
import { OfficeExpensesView } from "../financials/OfficeExpensesView";
import { OfficeFinancialsView } from "../financials/OfficeFinancialsView";
import { OfficeWalletsView } from "../financials/OfficeWalletsView";
import { OfficeRequisitionsView } from "../requisitions/OfficeRequisitionsView";

const mockCan = vi.fn<
  (perm: string, scope?: unknown, options?: { requiredModule?: string | readonly string[] | null }) => boolean
>(() => true);

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: (
    perm: string,
    scope?: unknown,
    options?: { requiredModule?: string | readonly string[] | null }
  ) => ({
    allowed: mockCan(perm, scope, options),
  }),
}));

const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a50";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a60";
const USER_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a61";
const WALLET_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a67";
const CAT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a68";

function renderWithQueryClient(queryClient: QueryClient, node: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(QueryClientProvider, { client: queryClient }, node)
  );
}

describe("Office financials review regressions", () => {
  beforeEach(() => {
    mockCan.mockReturnValue(true);
  });

  describe("happy paths", () => {
    it("renders server pagination bar when totalPages > 1 for requisitions, expenses, and wallets", () => {
      const pagedMeta = { page: 1, pageSize: 25, totalItems: 27, totalPages: 2 };
      const qc = new QueryClient();
      qc.setQueryData(officeKeys.settings.detail(OFFICE_ID), {
        officeId: OFFICE_ID,
        currency: "USD",
        updatedAt: "2026-12-03T00:00:00.000Z",
      });
      qc.setQueryData(officeKeys.requisitions.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: pagedMeta,
      });
      qc.setQueryData(officeKeys.expenses.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: pagedMeta,
      });
      qc.setQueryData(officeKeys.wallets.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: pagedMeta,
      });

      const reqHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeRequisitionsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(reqHtml).toContain("Page 1 of 2 (27 requisitions)");
      expect(reqHtml).toContain(">Next<");

      const expHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(expHtml).toContain("Page 1 of 2 (27 expenses)");

      const walletHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeWalletsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(walletHtml).toContain("Page 1 of 2 (27 wallets)");
    });
  });

  describe("edge cases", () => {
    it("hides requisitions/wallets tabs when wallets module is disabled and hides expenses when expenses module is disabled", () => {
      const qc = new QueryClient();
      qc.setQueryData(officeKeys.requisitions.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.expenses.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.wallets.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0 },
      });

      mockCan.mockImplementation((_perm, _scope, opts) => opts?.requiredModule !== "wallets");
      const expensesOnlyHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeFinancialsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(expensesOnlyHtml).toContain("Expenses");
      expect(expensesOnlyHtml).not.toContain("Requisitions");
      expect(expensesOnlyHtml).not.toContain("Wallets");

      mockCan.mockImplementation((_perm, _scope, opts) => opts?.requiredModule !== "expenses");
      const walletsOnlyHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeFinancialsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(walletsOnlyHtml).toContain("Requisitions");
      expect(walletsOnlyHtml).toContain("Wallets");
      expect(walletsOnlyHtml).not.toContain("Record Expense");
    });

    it("renders neutral money amounts and disables money actions when office currency is unknown", () => {
      const req: RequisitionDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a65",
        number: "REQ-0001",
        walletId: WALLET_ID,
        fileId: null,
        requestedBy: USER_ID,
        requestedAmountMinor: 500000,
        approvedAmountMinor: null,
        purpose: "Port clearance",
        status: "pending",
        decisions: [],
        disbursedBy: null,
        disbursedAt: null,
        createdAt: "2026-12-03T08:00:00.000Z",
      };
      const exp: ExpenseDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a66",
        number: "EXP-0001",
        walletId: WALLET_ID,
        categoryId: CAT_ID,
        categoryToken: "FUEL",
        categoryName: "Fuel",
        amountMinor: 135000,
        description: "Port fee",
        spentOn: "2026-12-03",
        fileId: null,
        clientId: null,
        status: "recorded",
        voidReason: null,
        voidedAt: null,
        createdBy: USER_ID,
        createdAt: "2026-12-03T09:00:00.000Z",
      };
      const wallet: WalletDto = {
        id: WALLET_ID,
        ownerMembershipId: USER_ID,
        name: "Golam Moula",
        balanceMinor: -85000,
        createdAt: "2026-12-03T10:00:00.000Z",
      };

      const qc = new QueryClient();
      qc.setQueryData(officeKeys.requisitions.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [req],
        meta: { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 },
      });
      qc.setQueryData(officeKeys.expenses.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [exp],
        meta: { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 },
      });
      qc.setQueryData(officeKeys.wallets.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [wallet],
        meta: { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 },
      });

      const reqHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeRequisitionsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(reqHtml).toContain("5,000");
      expect(reqHtml).not.toContain("$5,000");
      expect(reqHtml).not.toContain("USD");
      expect(reqHtml).toMatch(/disabled=""[^>]*>New Requisition</);

      const expHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(expHtml).toContain("1,350");
      expect(expHtml).not.toContain("$1,350");
      expect(expHtml).not.toContain("USD");
      expect(expHtml).toMatch(/disabled=""[^>]*>Record Expense</);

      const walletHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeWalletsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(walletHtml).toContain("-850");
      expect(walletHtml).not.toContain("-$850");
      expect(walletHtml).not.toContain("USD");
      expect(walletHtml).toMatch(/disabled=""[^>]*>Settle</);
      expect(walletHtml).toMatch(/disabled=""[^>]*>Adjust</);
    });
  });

  describe("error cases", () => {
    it("renders Access restricted in OfficeFinancialsView when both wallets and expenses modules are off", () => {
      mockCan.mockReturnValue(false);
      const qc = new QueryClient();
      const html = renderWithQueryClient(
        qc,
        React.createElement(OfficeFinancialsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(html).toContain("Access restricted");
    });
  });
});
