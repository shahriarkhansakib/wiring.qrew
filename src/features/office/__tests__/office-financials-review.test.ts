import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { officeKeys } from "@/api";
import type { ExpenseDto, FileDto, RequisitionDto, WalletDto } from "@/contracts";
import { CreateExpenseModal } from "../financials/OfficeExpenseModals";
import { OfficeExpensesView } from "../financials/OfficeExpensesView";
import { OfficeFinancialsView } from "../financials/OfficeFinancialsView";
import { OfficeWalletsView } from "../financials/OfficeWalletsView";
import { buildLinkedFileOptions, resolveSelectedFileOption } from "../office-ui-helpers";
import { CreateRequisitionModal } from "../requisitions/OfficeRequisitionModals";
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
      expect(reqHtml).toContain("27 records");
      expect(reqHtml).not.toContain("this page");

      const expHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(expHtml).toContain("Page 1 of 2 (27 expenses)");
      expect(expHtml).toContain("27 records");
      expect(expHtml).not.toContain("this page");

      const walletHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeWalletsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(walletHtml).toContain("Page 1 of 2 (27 wallets)");
      expect(walletHtml).toContain("27 records");
      expect(walletHtml).not.toContain("this page");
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

    it("keeps the selected file visible in both Create modals when search excludes it, and clears when None is chosen", () => {
      const fileA: FileDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a71",
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        number: 1,
        displayNumber: "FILE-A",
        title: "Alpha Shipment",
        clientId: null,
        clientName: null,
        stageId: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a72",
        stageName: "Intake",
        lifecycle: "open",
        fields: {},
        createdBy: USER_ID,
        completedAt: null,
        cancelledAt: null,
        archivedAt: null,
        createdAt: "2026-12-03T00:00:00.000Z",
        updatedAt: "2026-12-03T00:00:00.000Z",
      };
      const fileB: FileDto = {
        ...fileA,
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a73",
        number: 2,
        displayNumber: "FILE-B",
        title: "Beta Cargo",
      };

      const selectedA = resolveSelectedFileOption(fileA.id, [fileA, fileB], null);
      expect(selectedA).toEqual({ id: fileA.id, label: "FILE-A — Alpha Shipment" });

      expect(buildLinkedFileOptions([fileA, fileB], selectedA)).toHaveLength(3);
      expect(buildLinkedFileOptions([fileB], selectedA)).toEqual([
        { value: "", label: "None" },
        { value: fileA.id, label: "FILE-A — Alpha Shipment" },
        { value: fileB.id, label: "FILE-B — Beta Cargo" },
      ]);

      const cleared = resolveSelectedFileOption("", [fileB], selectedA);
      expect(cleared).toBeNull();
      expect(buildLinkedFileOptions([fileB], cleared)).toEqual([
        { value: "", label: "None" },
        { value: fileB.id, label: "FILE-B — Beta Cargo" },
      ]);

      const reqModalHtml = renderToStaticMarkup(
        React.createElement(CreateRequisitionModal, {
          open: true,
          onClose: () => {},
          onSubmit: () => {},
          purpose: "Port fee",
          onPurposeChange: () => {},
          amountInput: "100",
          onAmountInputChange: () => {},
          selectedFile: selectedA,
          onFileIdChange: () => {},
          files: [fileB],
          canReadFiles: true,
          fileSearch: "Beta",
          onFileSearchChange: () => {},
          officeCurrency: "USD",
          currencyReady: true,
          amountError: null,
          createError: null,
          isPending: false,
        })
      );
      expect(reqModalHtml).toContain(`value="${fileA.id}" selected=""`);
      expect(reqModalHtml).toContain("FILE-A — Alpha Shipment");
      expect(reqModalHtml).toContain("FILE-B — Beta Cargo");

      const expModalHtml = renderToStaticMarkup(
        React.createElement(CreateExpenseModal, {
          open: true,
          onClose: () => {},
          onSubmit: () => {},
          officeCurrency: "USD",
          currencyReady: true,
          categoryId: CAT_ID,
          onCategoryIdChange: () => {},
          categories: [],
          description: "Port fee",
          onDescriptionChange: () => {},
          amountInput: "100",
          onAmountInputChange: () => {},
          spentOn: "2026-12-03",
          onSpentOnChange: () => {},
          todayIso: "2026-12-03",
          selectedFile: selectedA,
          onFileIdChange: () => {},
          files: [fileB],
          canReadFiles: true,
          fileSearch: "Beta",
          onFileSearchChange: () => {},
          clientId: "",
          onClientIdChange: () => {},
          clients: [],
          canReadClients: false,
          amountError: null,
          spentOnError: null,
          createError: null,
          isPending: false,
        })
      );
      expect(expModalHtml).toContain(`value="${fileA.id}" selected=""`);
      expect(expModalHtml).toContain("FILE-A — Alpha Shipment");
      expect(expModalHtml).toContain("FILE-B — Beta Cargo");

      const expClearedHtml = renderToStaticMarkup(
        React.createElement(CreateExpenseModal, {
          open: true,
          onClose: () => {},
          onSubmit: () => {},
          officeCurrency: "USD",
          currencyReady: true,
          categoryId: CAT_ID,
          onCategoryIdChange: () => {},
          categories: [],
          description: "Port fee",
          onDescriptionChange: () => {},
          amountInput: "100",
          onAmountInputChange: () => {},
          spentOn: "2026-12-03",
          onSpentOnChange: () => {},
          todayIso: "2026-12-03",
          selectedFile: null,
          onFileIdChange: () => {},
          files: [fileB],
          canReadFiles: true,
          fileSearch: "Beta",
          onFileSearchChange: () => {},
          clientId: "",
          onClientIdChange: () => {},
          clients: [],
          canReadClients: false,
          amountError: null,
          spentOnError: null,
          createError: null,
          isPending: false,
        })
      );
      expect(expClearedHtml).toContain('value="" selected=""');
      expect(expClearedHtml).not.toContain("FILE-A — Alpha Shipment");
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
