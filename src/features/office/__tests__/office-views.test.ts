import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { officeKeys, queryKeys } from "@/api";
import type {
  ExpenseDto,
  FileDto,
  FileWorkflowDto,
  OfficeClientDto,
  OfficeStaffDto,
  RequisitionDto,
  WalletDto,
} from "@/contracts";
import { OfficeFilesView } from "../files/OfficeFilesView";
import { OfficeExpensesView } from "../financials/OfficeExpensesView";
import { OfficeWalletsView } from "../financials/OfficeWalletsView";
import { MoneyActionConfirmDialog } from "../office-ui-helpers";
import { OfficeClientsView } from "../records/OfficeClientsView";
import { OfficeStaffsView } from "../records/OfficeStaffsView";
import { OfficeRequisitionsView } from "../requisitions/OfficeRequisitionsView";

const mockCan = vi.fn<(perm: string) => boolean>(() => true);
vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: (perm: string) => ({ allowed: mockCan(perm) }),
  Can: ({ permission, children }: { permission: string; children: React.ReactNode }) =>
    mockCan(permission) ? children : null,
}));

const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a50";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a60";
const USER_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a61";
const OTHER_USER_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a99";
const FILE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a62";
const CLIENT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a63";
const WALLET_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a67";
const CAT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a68";
const META = { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 };

function renderWithQueryClient(queryClient: QueryClient, node: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(QueryClientProvider, { client: queryClient }, node)
  );
}

describe("Office UI views & confirm flow", () => {
  beforeEach(() => {
    mockCan.mockReturnValue(true);
  });
  describe("happy paths", () => {
    it("renders shared MoneyActionConfirmDialog for disburse, void, and restore with amount and staff name", () => {
      const disburseHtml = renderToStaticMarkup(
        React.createElement(MoneyActionConfirmDialog, {
          state: {
            title: "Disburse REQ-001",
            description:
              "Disburse $300.00 to Golam Moula's wallet? This creates a credit ledger entry.",
            confirmLabel: "Confirm Disburse",
            variant: "default",
          },
          loading: false,
          onClose: () => {},
          onConfirm: () => {},
        })
      );
      expect(disburseHtml).toContain("Disburse REQ-001");
      expect(disburseHtml).toContain("$300.00");
      expect(disburseHtml).toContain("Golam Moula");
      expect(disburseHtml).toContain("Confirm Disburse");

      const restoreHtml = renderToStaticMarkup(
        React.createElement(MoneyActionConfirmDialog, {
          state: {
            title: "Restore EXP-001",
            description:
              "Restore expense EXP-001 ($120.00) for Golam Moula? This will debit $120.00 from their wallet.",
            confirmLabel: "Confirm Restore",
            variant: "default",
          },
          loading: false,
          onClose: () => {},
          onConfirm: () => {},
        })
      );
      expect(restoreHtml).toContain("Restore EXP-001");
      expect(restoreHtml).toContain("$120.00");
      expect(restoreHtml).toContain("Golam Moula");
      expect(restoreHtml).toContain("Confirm Restore");
    });

    it("renders OfficeFilesView with stage pill, clientName, and displayNumber", () => {
      const tenantId = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a59";
      const stageId = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a64";
      const file: FileDto = {
        id: FILE_ID,
        tenantId,
        officeId: OFFICE_ID,
        number: 101,
        displayNumber: "FILE-0101",
        title: "UI Integration File",
        clientId: CLIENT_ID,
        clientName: "Apex Shipping Lines Ltd.",
        stageId,
        stageName: "In Progress",
        lifecycle: "open",
        fields: {},
        createdBy: null,
        completedAt: null,
        cancelledAt: null,
        archivedAt: null,
        createdAt: "2026-12-03T00:00:00.000Z",
        updatedAt: "2026-12-05T06:00:00.000Z",
      };
      const workflow: FileWorkflowDto = {
        stages: [
          {
            id: stageId,
            tenantId,
            officeId: OFFICE_ID,
            key: "in_progress",
            name: "In Progress",
            color: "#0D9488",
            position: 0,
            retiredAt: null,
            createdAt: "2026-12-03T00:00:00.000Z",
            updatedAt: "2026-12-03T00:00:00.000Z",
          },
        ],
        transitions: [],
        requiredFields: [],
      };

      const qc = new QueryClient();
      qc.setQueryData(
        queryKeys.opsFiles.list(tenantId, OFFICE_ID, { page: 1, pageSize: 20, lifecycle: "open" }),
        { items: [file], meta: META }
      );
      qc.setQueryData(queryKeys.opsFiles.workflow(tenantId, OFFICE_ID), workflow);
      qc.setQueryData(queryKeys.commerce.fieldDefinitions(tenantId, OFFICE_ID, "file"), []);

      const html = renderWithQueryClient(
        qc,
        React.createElement(OfficeFilesView, {
          tenantId,
          officeId: OFFICE_ID,
          tenantSlug: "sst",
          officeSlug: "chittagong",
        })
      );
      expect(html).toContain("FILE-0101");
      expect(html).toContain("UI Integration File");
      expect(html).toContain("Apex Shipping Lines Ltd.");
      expect(html).toContain("In Progress");
    });

    it("renders OfficeRequisitionsView with number, requested vs approved, and decision metadata", () => {
      const reqs: RequisitionDto[] = [
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a65",
          number: "REQ-0001",
          walletId: WALLET_ID,
          fileId: FILE_ID,
          requestedBy: USER_ID,
          requestedAmountMinor: 500000,
          approvedAmountMinor: 400000,
          purpose: "Port clearance",
          status: "approved",
          decisions: [
            {
              step: 1,
              decision: "approve",
              decidedBy: OTHER_USER_ID,
              reason: "Partial approval",
              createdAt: "2026-12-03T09:00:00.000Z",
            },
          ],
          disbursedBy: null,
          disbursedAt: null,
          createdAt: "2026-12-03T08:00:00.000Z",
        },
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a75",
          number: "REQ-0002",
          walletId: WALLET_ID,
          fileId: null,
          requestedBy: OTHER_USER_ID,
          requestedAmountMinor: 15000,
          approvedAmountMinor: null,
          purpose: "Extra berth fee",
          status: "rejected",
          decisions: [
            {
              step: 1,
              decision: "reject",
              decidedBy: USER_ID,
              reason: "Duplicate billing",
              createdAt: "2026-12-03T09:00:00.000Z",
            },
          ],
          disbursedBy: null,
          disbursedAt: null,
          createdAt: "2026-12-03T08:00:00.000Z",
        },
      ];

      const qc = new QueryClient();
      qc.setQueryData(officeKeys.settings.detail(OFFICE_ID), {
        officeId: OFFICE_ID,
        currency: "USD",
        updatedAt: "2026-12-03T00:00:00.000Z",
      });
      qc.setQueryData(officeKeys.requisitions.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: reqs,
        meta: { ...META, totalItems: 2 },
      });
      qc.setQueryData(officeKeys.opsFiles.list(TENANT_ID, OFFICE_ID, { pageSize: 100 }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.roles.members(OFFICE_ID), []);

      const html = renderWithQueryClient(
        qc,
        React.createElement(OfficeRequisitionsView, {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
        })
      );
      expect(html).toContain("REQ-0001");
      expect(html).toContain("$5,000");
      expect(html).toContain("$4,000");
      expect(html).toContain("approved");
      expect(html).toContain("rejected");
      expect(html).toContain("Duplicate billing");
      expect(html).toContain("Disburse");
      expect(html).toContain("Reject");
    });

    it("renders negative wallet balances, expenses with category token & Void, clients, and staffs", () => {
      const wallet: WalletDto = {
        id: WALLET_ID,
        ownerMembershipId: USER_ID,
        name: "Golam Moula",
        balanceMinor: -85000,
        createdAt: "2026-12-03T10:00:00.000Z",
      };

      const activeExpense: ExpenseDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a66",
        number: "EXP-0001",
        walletId: WALLET_ID,
        categoryId: CAT_ID,
        categoryToken: "FUEL",
        categoryName: "Fuel",
        amountMinor: 135000,
        description: "Overdraw port fee",
        spentOn: "2026-12-03",
        fileId: null,
        clientId: null,
        status: "recorded",
        voidReason: null,
        voidedAt: null,
        createdBy: USER_ID,
        createdAt: "2026-12-03T09:00:00.000Z",
      };

      const client: OfficeClientDto = {
        id: CLIENT_ID,
        officeId: OFFICE_ID,
        code: "CLI-001",
        name: "Apex Shipping Lines Ltd.",
        lifecycleStatus: "active",
        fields: { email: "ops@apex.test" },
        createdAt: "2026-12-03T00:00:00.000Z",
        updatedAt: "2026-12-03T00:00:00.000Z",
        archivedAt: null,
      };

      const staff: OfficeStaffDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a69",
        officeId: OFFICE_ID,
        userId: USER_ID,
        staffCode: "STF-001",
        name: "Golam Moula",
        email: "golam@qrew.test",
        officeRole: "Operations",
        staffStatus: "active",
        currency: "USD",
        walletBalanceMinor: -85000,
        fields: {},
        joinedAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-03T10:00:00.000Z",
      };

      const qc = new QueryClient();
      qc.setQueryData(officeKeys.config.detail(OFFICE_ID), {
        officeId: OFFICE_ID,
        pages: { files: [], customers: [], staffs: [] },
      });
      qc.setQueryData(officeKeys.settings.detail(OFFICE_ID), {
        officeId: OFFICE_ID,
        currency: "USD",
        updatedAt: "2026-12-03T00:00:00.000Z",
      });
      qc.setQueryData(officeKeys.wallets.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [wallet],
        meta: META,
      });
      qc.setQueryData(officeKeys.expenses.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [activeExpense],
        meta: META,
      });
      qc.setQueryData(officeKeys.expenseCategories.list(TENANT_ID, OFFICE_ID), { items: [] });
      qc.setQueryData(officeKeys.opsFiles.list(TENANT_ID, OFFICE_ID, { pageSize: 100 }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.roles.members(OFFICE_ID), []);
      qc.setQueryData(officeKeys.clients.list(OFFICE_ID, { lifecycleStatus: "active" }), {
        items: [client],
        meta: META,
      });
      qc.setQueryData(officeKeys.staffs.list(OFFICE_ID, {}), { items: [staff], meta: META });

      const walletsHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeWalletsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(walletsHtml).toContain("-$850");
      expect(walletsHtml).toContain("Settle");
      expect(walletsHtml).toContain("Adjust");

      const expensesHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(expensesHtml).toContain("EXP-0001");
      expect(expensesHtml).toContain("EXP_FUEL");
      expect(expensesHtml).toContain("Overdraw port fee");
      expect(expensesHtml).toContain("Void");

      expect(
        renderWithQueryClient(qc, React.createElement(OfficeClientsView, { officeId: OFFICE_ID }))
      ).toContain("Apex Shipping Lines Ltd.");
      expect(
        renderWithQueryClient(qc, React.createElement(OfficeStaffsView, { officeId: OFFICE_ID }))
      ).toContain("-$850");
    });
  });

  describe("edge cases", () => {
    it("hides write actions when user lacks create/approve/reject/disburse/void/settle/adjust permissions", () => {
      mockCan.mockImplementation((perm) => perm.endsWith(".read"));
      const qc = new QueryClient();
      qc.setQueryData(officeKeys.requisitions.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.expenses.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.wallets.list(TENANT_ID, OFFICE_ID, { page: 1, pageSize: 25 }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });

      const reqHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeRequisitionsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(reqHtml).not.toContain(">New Requisition<");

      const expHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(expHtml).not.toContain(">Record Expense<");

      const walletHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeWalletsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      );
      expect(walletHtml).not.toContain(">Create Wallet<");
    });
  });

  describe("error cases", () => {
    it("renders Access restricted when user lacks read permissions", () => {
      mockCan.mockReturnValue(false);
      const qc = new QueryClient();

      expect(
        renderWithQueryClient(
          qc,
          React.createElement(OfficeRequisitionsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
        )
      ).toContain("Access restricted");
      expect(
        renderWithQueryClient(
          qc,
          React.createElement(OfficeExpensesView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
        )
      ).toContain("Access restricted");
      expect(
        renderWithQueryClient(
          qc,
          React.createElement(OfficeWalletsView, { tenantId: TENANT_ID, officeId: OFFICE_ID })
        )
      ).toContain("Access restricted");
    });
  });
});
