import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError, officeKeys } from "@/api";
import {
  validateOfficeConfiguredFields,
  type OfficeClientDto,
  type OfficeConfiguredPagesDto,
  type OfficeFileDto,
  type OfficeStaffDto,
} from "@/contracts";
import { createDefaultOfficeWorkspaceConfig } from "@/lib/office-sections-config";
import { ConfiguredFieldsInputs } from "../office-ui-helpers";
import { OfficeFileModal } from "../files/OfficeFileModal";
import { OfficeFilesView } from "../files/OfficeFilesView";
import { OfficeClientsView } from "../records/OfficeClientsView";
import { OfficeStaffsView } from "../records/OfficeStaffsView";

const CUSTOM_OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a88";
const USER_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a61";
const CLIENT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a63";
const META = { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 };

const NON_DEFAULT_CONFIG: OfficeConfiguredPagesDto = {
  officeId: CUSTOM_OFFICE_ID,
  pages: {
    files: [
      {
        key: "vesselImo",
        label: "Vessel IMO",
        type: "text",
        required: true,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
      },
      {
        key: "tonnage",
        label: "Gross Tonnage",
        type: "number",
        required: false,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
      },
      {
        key: "priority",
        label: "Priority Tier",
        type: "select",
        required: true,
        options: ["Standard", "Express"],
        showInTable: true,
        showInForm: true,
        showInDetails: true,
      },
      {
        key: "hazardous",
        label: "Hazardous Cargo",
        type: "checkbox",
        required: false,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
      },
    ],
    customers: [
      {
        key: "taxId",
        label: "BIN / Tax ID",
        type: "text",
        required: true,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
      },
      {
        key: "creditTerms",
        label: "Credit Terms",
        type: "select",
        required: false,
        options: ["Net 15", "Net 45"],
        showInTable: true,
        showInForm: true,
        showInDetails: true,
      },
    ],
    staffs: [
      {
        key: "shift",
        label: "Duty Shift",
        type: "select",
        required: true,
        options: ["Day", "Night"],
        showInTable: true,
        showInForm: true,
        showInDetails: true,
      },
      {
        key: "certified",
        label: "Port Certified",
        type: "checkbox",
        required: false,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
      },
    ],
    products: [],
    suppliers: [],
    orders: [],
  },
};

function renderWithQueryClient(queryClient: QueryClient, node: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(QueryClientProvider, { client: queryClient }, node)
  );
}

describe("Office dynamic configured fields (Issue #65)", () => {
  it("renders non-default configured table columns and values across Files, Clients, and Staffs", () => {
    const file: OfficeFileDto = {
      id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a62",
      officeId: CUSTOM_OFFICE_ID,
      fileCode: "MGL-88",
      title: "Custom Config Shipment",
      clientId: CLIENT_ID,
      clientName: "Bengal Maritime Ltd.",
      workflowId: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a64",
      workflowVersionId: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a74",
      stageKey: "created",
      stageLabel: "Created",
      isTerminalStage: false,
      stageEnteredAt: "2026-12-05T06:00:00.000Z",
      lifecycleStatus: "active",
      currency: "BDT",
      totalExpensesMinor: 50000,
      fields: {
        vesselImo: "IMO-9482100",
        tonnage: 18500,
        priority: "Express",
        hazardous: true,
      },
      attachments: [],
      invoices: [],
      createdAt: "2026-12-03T00:00:00.000Z",
      updatedAt: "2026-12-05T06:00:00.000Z",
      archivedAt: null,
    };

    const client: OfficeClientDto = {
      id: CLIENT_ID,
      officeId: CUSTOM_OFFICE_ID,
      code: "CLI-88",
      name: "Bengal Maritime Ltd.",
      lifecycleStatus: "active",
      fields: { taxId: "BIN-440219", creditTerms: "Net 45" },
      createdAt: "2026-12-03T00:00:00.000Z",
      updatedAt: "2026-12-03T00:00:00.000Z",
      archivedAt: null,
    };

    const staff: OfficeStaffDto = {
      id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a69",
      officeId: CUSTOM_OFFICE_ID,
      userId: USER_ID,
      staffCode: "STF-88",
      name: "Tariq Hasan",
      email: "tariq@qrew.test",
      officeRole: "Operations",
      staffStatus: "active",
      currency: "BDT",
      walletBalanceMinor: 100000,
      fields: { shift: "Night", certified: true },
      joinedAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-03T10:00:00.000Z",
    };

    const qc = new QueryClient();
    qc.setQueryData(officeKeys.config.detail(CUSTOM_OFFICE_ID), NON_DEFAULT_CONFIG);
    qc.setQueryData(officeKeys.settings.detail(CUSTOM_OFFICE_ID), {
      officeId: CUSTOM_OFFICE_ID,
      currency: "BDT",
      updatedAt: "2026-12-03T00:00:00.000Z",
    });
    qc.setQueryData(officeKeys.files.list(CUSTOM_OFFICE_ID, { lifecycleStatus: "active" }), {
      items: [file],
      meta: META,
    });
    qc.setQueryData(officeKeys.clients.list(CUSTOM_OFFICE_ID, { lifecycleStatus: "active" }), {
      items: [client],
      meta: META,
    });
    qc.setQueryData(officeKeys.staffs.list(CUSTOM_OFFICE_ID, {}), { items: [staff], meta: META });

    const filesHtml = renderWithQueryClient(
      qc,
      React.createElement(OfficeFilesView, { officeId: CUSTOM_OFFICE_ID })
    );
    expect(filesHtml).toContain("Vessel IMO");
    expect(filesHtml).toContain("IMO-9482100");
    expect(filesHtml).toContain("Express");
    expect(filesHtml).toContain("Yes");

    const clientsHtml = renderWithQueryClient(
      qc,
      React.createElement(OfficeClientsView, { officeId: CUSTOM_OFFICE_ID })
    );
    expect(clientsHtml).toContain("BIN / Tax ID");
    expect(clientsHtml).toContain("BIN-440219");
    expect(clientsHtml).toContain("Net 45");

    const staffsHtml = renderWithQueryClient(
      qc,
      React.createElement(OfficeStaffsView, { officeId: CUSTOM_OFFICE_ID })
    );
    expect(staffsHtml).toContain("Duty Shift");
    expect(staffsHtml).toContain("Night");
    expect(staffsHtml).toContain("Port Certified");
    expect(staffsHtml).toContain("Edit Fields");
  });

  it("renders non-default form fields in OfficeFileModal and handles config loading/error states", async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, retryOnMount: false } },
    });

    const modalHtml = renderWithQueryClient(
      qc,
      React.createElement(OfficeFileModal, {
        open: true,
        officeId: CUSTOM_OFFICE_ID,
        file: null,
        clients: [],
        fieldConfigs: NON_DEFAULT_CONFIG.pages.files,
        onClose: () => {},
      })
    );
    expect(modalHtml).toContain("Vessel IMO");
    expect(modalHtml).toContain("Gross Tonnage");
    expect(modalHtml).toContain("Priority Tier");
    expect(modalHtml).toContain("Express");
    expect(modalHtml).toContain("Hazardous Cargo");

    // Loading state disables New File & New Client
    qc.setQueryData(officeKeys.files.list(CUSTOM_OFFICE_ID, { lifecycleStatus: "active" }), {
      items: [],
      meta: { ...META, totalItems: 0, totalPages: 0 },
    });
    qc.setQueryData(officeKeys.clients.list(CUSTOM_OFFICE_ID, { lifecycleStatus: "active" }), {
      items: [],
      meta: { ...META, totalItems: 0, totalPages: 0 },
    });
    expect(
      renderWithQueryClient(qc, React.createElement(OfficeFilesView, { officeId: CUSTOM_OFFICE_ID }))
    ).toMatch(/<button[^>]*disabled=""[^>]*>New File<\/button>/);
    expect(
      renderWithQueryClient(
        qc,
        React.createElement(OfficeClientsView, { officeId: CUSTOM_OFFICE_ID })
      )
    ).toMatch(/<button[^>]*disabled=""[^>]*>New Client<\/button>/);

    // Error state surfaces Alert with Retry
    const configErr = new ApiError({
      status: 500,
      code: "INTERNAL_ERROR",
      message: "Config service down",
    });
    await qc
      .fetchQuery({
        queryKey: officeKeys.config.detail(CUSTOM_OFFICE_ID),
        queryFn: () => Promise.reject(configErr),
        retry: false,
      })
      .catch(() => {});

    const errHtml = renderWithQueryClient(
      qc,
      React.createElement(OfficeFilesView, { officeId: CUSTOM_OFFICE_ID })
    );
    expect(errHtml).toContain("Failed to load office field configuration");
    expect(errHtml).toContain("Config service down");
    expect(errHtml).toContain("Retry");
  });

  it("renders default office non-DTO fields (email, address, phone, billingTerms) without isSystem", () => {
    const defaultConfig = createDefaultOfficeWorkspaceConfig(CUSTOM_OFFICE_ID);
    const defaultClientFields = defaultConfig.pages.customers.fields;
    const defaultFileFields = defaultConfig.pages.files.fields;

    expect(defaultClientFields.find((f) => f.key === "name")?.isSystem).toBe(true);
    for (const key of ["email", "address", "phone"]) {
      const field = defaultClientFields.find((f) => f.key === key);
      expect(field?.isSystem).not.toBe(true);
      expect(field?.required).toBe(true);
    }

    const billingTerms = defaultFileFields.find((f) => f.key === "billingTerms");
    expect(billingTerms?.isSystem).not.toBe(true);

    const clientFormHtml = renderToStaticMarkup(
      React.createElement(ConfiguredFieldsInputs, {
        fieldConfigs: defaultClientFields.filter((f) => !f.isSystem),
        values: {},
        onChange: () => {},
        fieldErrors: {},
      })
    );
    expect(clientFormHtml).toContain("Email");
    expect(clientFormHtml).toContain("Address");
    expect(clientFormHtml).toContain("Phone");

    const clientValidation = validateOfficeConfiguredFields(
      { email: "ops@apex.test", address: "Chittagong Port", phone: "+8801700000000" },
      defaultClientFields.filter((f) => !f.isSystem)
    );
    expect(clientValidation.valid).toBe(true);

    const qc = new QueryClient();
    const fileModalHtml = renderWithQueryClient(
      qc,
      React.createElement(OfficeFileModal, {
        open: true,
        officeId: CUSTOM_OFFICE_ID,
        file: null,
        clients: [],
        fieldConfigs: defaultFileFields,
        onClose: () => {},
      })
    );
    expect(fileModalHtml).toContain("Billing Terms");
    const fileValidation = validateOfficeConfiguredFields(
      { billingTerms: "Net 30" },
      defaultFileFields.filter((f) => !f.isSystem)
    );
    expect(fileValidation.valid).toBe(true);
  });
});
