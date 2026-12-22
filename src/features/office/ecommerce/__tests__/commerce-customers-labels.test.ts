import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import { SEED_IDS } from "@/lib/seed-ids";
import { TermsContext, DEFAULT_EFFECTIVE_LABELS_CONTEXT } from "@/lib/terms-context";
import { CustomerDetailDrawer } from "../CustomerDetailDrawer";
import { EcommerceCustomersView } from "../EcommerceCustomersView";
import { CustomerEditorModal } from "../modals/CustomerEditorModal";

const mockCustomersQuery = vi.fn();
const mockCustomerQuery = vi.fn();

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: () => ({ allowed: true }),
  Can: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return {
    ...actual,
    useCommerceOfficeSettings: () => ({ isError: false, data: { currency: "BDT" } }),
    useCommerceFieldDefinitions: () => ({ isPending: false, isError: false, data: [] }),
    useCommerceCustomers: () => mockCustomersQuery(),
    useCommerceCustomer: () => mockCustomerQuery(),
    useCommerceOrders: () => ({ isLoading: false, isError: false, data: { items: [] } }),
    useArchiveCommerceCustomer: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCreateCommerceCustomer: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useUpdateCommerceCustomer: () => ({ mutateAsync: vi.fn(), isPending: false }),
  };
});

function renderWithClientLabel(
  ui: React.ReactElement,
  label: { nav: string; singular: string; plural: string }
): string {
  return renderToStaticMarkup(
    React.createElement(
      TermsContext.Provider,
      {
        value: {
          ...DEFAULT_EFFECTIVE_LABELS_CONTEXT,
          moduleLabels: {
            ...DEFAULT_EFFECTIVE_LABELS_CONTEXT.moduleLabels,
            clients: label,
          },
        },
      },
      React.createElement(UiFeedbackProvider, null, ui)
    )
  );
}

describe("EcommerceCustomersView & dialogs module label", () => {
  beforeEach(() => {
    mockCustomersQuery.mockReset().mockReturnValue({
      isPending: false,
      error: null,
      data: { items: [], meta: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } },
      refetch: vi.fn(),
    });
    mockCustomerQuery.mockReset().mockReturnValue({
      isPending: false,
      isError: false,
      data: null,
      error: null,
    });
  });

  describe("happy paths", () => {
    it("uses Clients / Add client / No clients yet when module label is Clients", () => {
      const html = renderWithClientLabel(
        React.createElement(EcommerceCustomersView, {
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        }),
        { nav: "Clients", singular: "Client", plural: "Clients" }
      );
      expect(html).toContain("Clients");
      expect(html).toContain("Add client");
      expect(html).toContain("No clients yet");
      expect(html).toContain('aria-label="Search clients"');
    });
  });

  describe("edge cases", () => {
    it("updates list, editor modal, and detail drawer when module label is renamed to Accounts", () => {
      const label = { nav: "Accounts", singular: "Account", plural: "Accounts" };
      const listHtml = renderWithClientLabel(
        React.createElement(EcommerceCustomersView, {
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        }),
        label
      );
      expect(listHtml).toContain("Accounts");
      expect(listHtml).toContain("Add account");
      expect(listHtml).toContain("No accounts yet");

      const modalHtml = renderWithClientLabel(
        React.createElement(CustomerEditorModal, {
          open: true,
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
          customer: null,
          customerFields: [],
          customerFieldsUnavailable: false,
          onClose: vi.fn(),
        }),
        label
      );
      expect(modalHtml).toContain("Add account");

      const drawerHtml = renderWithClientLabel(
        React.createElement(CustomerDetailDrawer, {
          open: true,
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
          customerId: "c1",
          currency: "BDT",
          customerFields: [],
          customerFieldsUnavailable: false,
          onClose: vi.fn(),
          onEdit: vi.fn(),
          onArchive: vi.fn(),
        }),
        label
      );
      expect(drawerHtml).toContain("Account details");
    });
  });

  describe("error cases", () => {
    it("uses the configured plural label in load error alerts", () => {
      mockCustomersQuery.mockReturnValue({
        isPending: false,
        error: new Error("Network down"),
        data: undefined,
        refetch: vi.fn(),
      });
      const html = renderWithClientLabel(
        React.createElement(EcommerceCustomersView, {
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        }),
        { nav: "Clients", singular: "Client", plural: "Clients" }
      );
      expect(html).toContain("Could not load clients");
    });
  });
});
