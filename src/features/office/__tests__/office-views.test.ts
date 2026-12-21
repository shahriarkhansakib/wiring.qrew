import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError, officeKeys, queryKeys } from "@/api";
import type {
  FileDto,
  FileWorkflowDto,
  OfficeClientDto,
  OfficeExpenseDto,
  OfficeRequisitionDto,
  OfficeStaffDto,
  OfficeWalletDto,
} from "@/contracts";
import { OfficeFilesView } from "../files/OfficeFilesView";
import { OfficeExpensesView } from "../financials/OfficeExpensesView";
import { OfficeWalletsView } from "../financials/OfficeWalletsView";
import { MoneyActionConfirmDialog } from "../office-ui-helpers";
import { OfficeClientsView } from "../records/OfficeClientsView";
import { OfficeStaffsView } from "../records/OfficeStaffsView";
import { OfficeRequisitionsView } from "../requisitions/OfficeRequisitionsView";

const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a60";
const USER_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a61";
const OTHER_USER_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a99";
const FILE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a62";
const CLIENT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a63";
const META = { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 };

function renderWithQueryClient(queryClient: QueryClient, node: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(QueryClientProvider, { client: queryClient }, node)
  );
}

describe("Office UI views & confirm flow", () => {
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
          tenantSlug: "sst" as never,
          officeSlug: "chittagong" as never,
        })
      );
      expect(html).toContain("FILE-0101");
      expect(html).toContain("UI Integration File");
      expect(html).toContain("Apex Shipping Lines Ltd.");
      expect(html).toContain("In Progress");
    });

    it("renders OfficeRequisitionsView with disbursed/rejected metadata and disables self-approval", () => {
      const reqs: OfficeRequisitionDto[] = [
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a65",
          officeId: OFFICE_ID,
          requisitionNo: "REQ-001",
          requestedByUserId: USER_ID,
          requestedByName: "Golam Moula",
          fileId: FILE_ID,
          fileLabel: "FILE-UI-101",
          purpose: "Port clearance",
          currency: "USD",
          amountMinor: 30000,
          status: "pending",
          decidedBy: null,
          decidedByName: null,
          decidedAt: null,
          rejectionReason: null,
          fields: {},
          requestedAt: "2026-12-03T08:00:00.000Z",
          disbursedAt: null,
          updatedAt: "2026-12-03T08:00:00.000Z",
        },
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a75",
          officeId: OFFICE_ID,
          requisitionNo: "REQ-002",
          requestedByUserId: OTHER_USER_ID,
          requestedByName: "Finance Lead",
          fileId: null,
          fileLabel: null,
          purpose: "Extra berth fee",
          currency: "USD",
          amountMinor: 15000,
          status: "rejected",
          decidedBy: USER_ID,
          decidedByName: "Golam Moula",
          decidedAt: "2026-12-03T09:00:00.000Z",
          rejectionReason: "Duplicate billing",
          fields: {},
          requestedAt: "2026-12-03T08:00:00.000Z",
          disbursedAt: null,
          updatedAt: "2026-12-03T09:00:00.000Z",
        },
      ];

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
      qc.setQueryData(officeKeys.requisitions.list(OFFICE_ID, {}), {
        items: reqs,
        meta: { ...META, totalItems: 2 },
      });
      qc.setQueryData(officeKeys.files.list(OFFICE_ID, { lifecycleStatus: "active" }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.staffs.list(OFFICE_ID, {}), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });

      const html = renderWithQueryClient(
        qc,
        React.createElement(OfficeRequisitionsView, {
          officeId: OFFICE_ID,
          currentActorUserId: USER_ID,
        })
      );
      expect(html).toContain("pending");
      expect(html).toContain("rejected");
      expect(html).toContain("Duplicate billing");
      expect(html).toContain("Requesters cannot approve their own requisition");
    });

    it("renders negative wallet balances, expenses with Void / Archive, clients, and staffs", () => {
      const wallet: OfficeWalletDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a67",
        officeId: OFFICE_ID,
        userId: USER_ID,
        staffName: "Golam Moula",
        staffEmail: "golam@qrew.test",
        officeRole: "Operations",
        staffStatus: "active",
        currency: "USD",
        balanceMinor: -85000,
        updatedAt: "2026-12-03T10:00:00.000Z",
      };

      const activeExpense: OfficeExpenseDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a66",
        officeId: OFFICE_ID,
        recordNo: "EXP-001",
        spentByUserId: USER_ID,
        spentByName: "Golam Moula",
        fileId: null,
        fileLabel: null,
        currency: "USD",
        amountMinor: 135000,
        description: "Overdraw port fee",
        lifecycleStatus: "active",
        fields: {},
        spentAt: "2026-12-03T09:00:00.000Z",
        createdAt: "2026-12-03T09:00:00.000Z",
      };

      const archivedExpense: OfficeExpenseDto = {
        ...activeExpense,
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a88",
        recordNo: "EXP-002",
        lifecycleStatus: "archived",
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
      qc.setQueryData(officeKeys.wallets.list(OFFICE_ID, {}), { items: [wallet], meta: META });
      qc.setQueryData(officeKeys.expenses.list(OFFICE_ID, { lifecycleStatus: "active" }), {
        items: [activeExpense],
        meta: META,
      });
      qc.setQueryData(officeKeys.expenses.list(OFFICE_ID, { lifecycleStatus: "archived" }), {
        items: [archivedExpense],
        meta: META,
      });
      qc.setQueryData(officeKeys.files.list(OFFICE_ID, { lifecycleStatus: "active" }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.clients.list(OFFICE_ID, { lifecycleStatus: "active" }), {
        items: [client],
        meta: META,
      });
      qc.setQueryData(officeKeys.staffs.list(OFFICE_ID, {}), { items: [staff], meta: META });

      expect(
        renderWithQueryClient(qc, React.createElement(OfficeWalletsView, { officeId: OFFICE_ID }))
      ).toContain("-$850");
      const activeExpensesHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, { officeId: OFFICE_ID })
      );
      expect(activeExpensesHtml).toContain("Overdraw port fee");
      expect(activeExpensesHtml).toContain("Void / Archive");

      const archivedExpensesHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, {
          officeId: OFFICE_ID,
          initialLifecycleStatus: "archived",
        })
      );
      expect(archivedExpensesHtml).toContain("Reversed");
      expect(archivedExpensesHtml).toContain("Unarchive");

      expect(
        renderWithQueryClient(qc, React.createElement(OfficeClientsView, { officeId: OFFICE_ID }))
      ).toContain("Apex Shipping Lines Ltd.");
      expect(
        renderWithQueryClient(qc, React.createElement(OfficeStaffsView, { officeId: OFFICE_ID }))
      ).toContain("-$850");
    });
  });

  describe("edge cases", () => {
    it("disables create forms and avoids USD fallback while office settings are still loading", () => {
      const qc = new QueryClient();
      qc.setQueryData(officeKeys.requisitions.list(OFFICE_ID, {}), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.expenses.list(OFFICE_ID, { lifecycleStatus: "active" }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.files.list(OFFICE_ID, { lifecycleStatus: "active" }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.staffs.list(OFFICE_ID, {}), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });

      const reqHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeRequisitionsView, { officeId: OFFICE_ID })
      );
      expect(reqHtml).toContain("Amount (Loading...)");
      expect(reqHtml).not.toContain("Amount (USD)");
      expect(reqHtml).toMatch(/<button[^>]*disabled=""[^>]*>New Requisition<\/button>/);

      const expHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, { officeId: OFFICE_ID })
      );
      expect(expHtml).toContain("Amount (Loading...)");
      expect(expHtml).not.toContain("Amount (USD)");
      expect(expHtml).toMatch(/<button[^>]*disabled=""[^>]*>Record Expense<\/button>/);
    });
  });

  describe("error cases", () => {
    it("surfaces settings fetch error with Retry and keeps create forms disabled", async () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, retryOnMount: false } },
      });
      const settingsErr = new ApiError({
        status: 500,
        code: "INTERNAL_ERROR",
        message: "Settings service unavailable",
      });

      await qc
        .fetchQuery({
          queryKey: officeKeys.settings.detail(OFFICE_ID),
          queryFn: () => Promise.reject(settingsErr),
          retry: false,
        })
        .catch(() => {});

      qc.setQueryData(officeKeys.requisitions.list(OFFICE_ID, {}), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });
      qc.setQueryData(officeKeys.expenses.list(OFFICE_ID, { lifecycleStatus: "active" }), {
        items: [],
        meta: { ...META, totalItems: 0, totalPages: 0 },
      });

      const reqHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeRequisitionsView, { officeId: OFFICE_ID })
      );
      expect(reqHtml).toContain("Failed to load office settings");
      expect(reqHtml).toContain("Settings service unavailable");
      expect(reqHtml).toContain("Retry");
      expect(reqHtml).toMatch(/<button[^>]*disabled=""[^>]*>New Requisition<\/button>/);

      const expHtml = renderWithQueryClient(
        qc,
        React.createElement(OfficeExpensesView, { officeId: OFFICE_ID })
      );
      expect(expHtml).toContain("Failed to load office settings");
      expect(expHtml).toContain("Retry");
      expect(expHtml).toMatch(/<button[^>]*disabled=""[^>]*>Record Expense<\/button>/);
    });
  });
});
