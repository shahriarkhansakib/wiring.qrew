import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { officeKeys } from "@/api";
import { DataTable, type DataTableColumn } from "@/components/ui";
import type {
  OfficeClientDto,
  OfficeExpenseDto,
  OfficeFileDto,
  OfficeRequisitionDto,
  OfficeStaffDto,
  OfficeWalletDto,
} from "@/contracts";
import { OfficeFilesView } from "../files/OfficeFilesView";
import { OfficeExpensesView } from "../financials/OfficeExpensesView";
import { OfficeWalletsView } from "../financials/OfficeWalletsView";
import { OfficeClientsView } from "../records/OfficeClientsView";
import { OfficeStaffsView } from "../records/OfficeStaffsView";
import { OfficeRequisitionsView } from "../requisitions/OfficeRequisitionsView";

const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a60";
const USER_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a61";
const FILE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a62";
const CLIENT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a63";
const META = { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 };

function renderWithQueryClient(queryClient: QueryClient, node: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(QueryClientProvider, { client: queryClient }, node)
  );
}

describe("Office UI views & DataTable", () => {
  it("renders DataTable headers, rows, loading skeletons, and empty state", () => {
    const columns: DataTableColumn<{ id: string; name: string }>[] = [
      { key: "name", header: "Name", sortable: true, render: (row) => row.name },
    ];

    const populated = renderToStaticMarkup(
      React.createElement(DataTable<{ id: string; name: string }>, {
        columns,
        rows: [{ id: "1", name: "MV Meghna" }],
        rowKey: (r) => r.id,
        sortKey: "name",
        sortDirection: "asc",
        onSort: () => {},
      })
    );
    expect(populated).toContain("MV Meghna");
    expect(populated).toContain("↑");

    const loading = renderToStaticMarkup(
      React.createElement(DataTable<{ id: string; name: string }>, {
        columns,
        rows: [],
        rowKey: (r) => r.id,
        isLoading: true,
        skeletonRows: 2,
      })
    );
    expect(loading).toContain('aria-hidden="true"');

    const empty = renderToStaticMarkup(
      React.createElement(DataTable<{ id: string; name: string }>, {
        columns,
        rows: [],
        rowKey: (r) => r.id,
        emptyTitle: "Nothing here",
        emptyDescription: "Add a record",
      })
    );
    expect(empty).toContain("Nothing here");
  });

  it("renders OfficeFilesView with QrewFlow stage badge, clientName, and formatted expenses", () => {
    const file: OfficeFileDto = {
      id: FILE_ID,
      officeId: OFFICE_ID,
      fileCode: "FILE-UI-101",
      title: "UI Integration File",
      clientId: CLIENT_ID,
      clientName: "Apex Shipping Lines Ltd.",
      workflowId: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a64",
      workflowVersionId: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a74",
      stageKey: "completed",
      stageLabel: "Completed",
      isTerminalStage: true,
      stageEnteredAt: "2026-12-05T06:00:00.000Z",
      lifecycleStatus: "active",
      currency: "USD",
      totalExpensesMinor: 24500,
      fields: {},
      attachments: [],
      invoices: [],
      createdAt: "2026-12-03T00:00:00.000Z",
      updatedAt: "2026-12-05T06:00:00.000Z",
      archivedAt: null,
    };

    const qc = new QueryClient();
    qc.setQueryData(officeKeys.settings.detail(OFFICE_ID), {
      officeId: OFFICE_ID,
      currency: "USD",
      updatedAt: "2026-12-03T00:00:00.000Z",
    });
    qc.setQueryData(officeKeys.files.list(OFFICE_ID, { lifecycleStatus: "active" }), {
      items: [file],
      meta: META,
    });
    qc.setQueryData(officeKeys.clients.list(OFFICE_ID, { lifecycleStatus: "active" }), {
      items: [],
      meta: { ...META, totalItems: 0, totalPages: 0 },
    });

    const html = renderWithQueryClient(
      qc,
      React.createElement(OfficeFilesView, { officeId: OFFICE_ID })
    );
    expect(html).toContain("FILE-UI-101");
    expect(html).toContain("UI Integration File");
    expect(html).toContain("Apex Shipping Lines Ltd.");
    expect(html).toContain("Completed");
    expect(html).toContain("USD");
    expect(html).toContain("$245");
  });

  it("renders OfficeRequisitionsView with disbursed and rejected decision metadata", () => {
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
        status: "disbursed",
        decidedBy: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a69",
        decidedByName: "Finance Lead",
        decidedAt: "2026-12-03T09:00:00.000Z",
        rejectionReason: null,
        fields: {},
        requestedAt: "2026-12-03T08:00:00.000Z",
        disbursedAt: "2026-12-03T10:00:00.000Z",
        updatedAt: "2026-12-03T10:00:00.000Z",
      },
      {
        id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a75",
        officeId: OFFICE_ID,
        requisitionNo: "REQ-002",
        requestedByUserId: USER_ID,
        requestedByName: "Golam Moula",
        fileId: null,
        fileLabel: null,
        purpose: "Extra berth fee",
        currency: "USD",
        amountMinor: 15000,
        status: "rejected",
        decidedBy: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a69",
        decidedByName: "Finance Lead",
        decidedAt: "2026-12-03T09:00:00.000Z",
        rejectionReason: "Duplicate billing",
        fields: {},
        requestedAt: "2026-12-03T08:00:00.000Z",
        disbursedAt: null,
        updatedAt: "2026-12-03T09:00:00.000Z",
      },
    ];

    const qc = new QueryClient();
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
    qc.setQueryData(officeKeys.wallets.list(OFFICE_ID, {}), {
      items: [],
      meta: { ...META, totalItems: 0, totalPages: 0 },
    });

    const html = renderWithQueryClient(
      qc,
      React.createElement(OfficeRequisitionsView, { officeId: OFFICE_ID })
    );
    expect(html).toContain("disbursed");
    expect(html).toContain("rejected");
    expect(html).toContain("Duplicate billing");
  });

  it("renders negative wallet balances, expenses, clients, and staffs", () => {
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

    const expense: OfficeExpenseDto = {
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
    qc.setQueryData(officeKeys.settings.detail(OFFICE_ID), {
      officeId: OFFICE_ID,
      currency: "USD",
      updatedAt: "2026-12-03T00:00:00.000Z",
    });
    qc.setQueryData(officeKeys.wallets.list(OFFICE_ID, {}), { items: [wallet], meta: META });
    qc.setQueryData(officeKeys.expenses.list(OFFICE_ID, { lifecycleStatus: "active" }), {
      items: [expense],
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
    expect(
      renderWithQueryClient(qc, React.createElement(OfficeExpensesView, { officeId: OFFICE_ID }))
    ).toContain("Overdraw port fee");
    expect(
      renderWithQueryClient(qc, React.createElement(OfficeClientsView, { officeId: OFFICE_ID }))
    ).toContain("Apex Shipping Lines Ltd.");
    expect(
      renderWithQueryClient(qc, React.createElement(OfficeStaffsView, { officeId: OFFICE_ID }))
    ).toContain("-$850");
  });
});
