import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildLinkedFileOptions, resolveSelectedFileOption } from "../../office-ui-helpers";
import {
  parseAdjustmentAmountInput,
  parsePaymentAmountInput,
  todayIsoDate,
} from "../finances-helpers";
import { RecordPaymentModal } from "../RecordPaymentModal";

const mockCan = vi.fn();
const mockFilesQuery = vi.fn();
const mockMethodsQuery = vi.fn();
const mockCustomersQuery = vi.fn();

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: (perm: string) => ({ allowed: mockCan(perm) }),
}));

vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return {
    ...actual,
    usePaymentMethods: () => mockMethodsQuery(),
    useCommerceCustomers: () => mockCustomersQuery(),
    useQrewOfficeFiles: () => mockFilesQuery(),
    useRecordPayment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  };
});

const SAMPLE_FILE = {
  id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a00",
  displayNumber: "FILE-0001",
  title: "Chittagong Port Shipment",
};

function renderModal(currencies?: readonly string[]): string {
  return renderToStaticMarkup(
    React.createElement(
      UiFeedbackProvider,
      null,
      React.createElement(RecordPaymentModal, {
        open: true,
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
        currencyCode: "BDT",
        currencies,
        onClose: vi.fn(),
      })
    )
  );
}

describe("RecordPaymentModal & payment amount parsing", () => {
  beforeEach(() => {
    mockCan.mockReset().mockReturnValue(true);
    mockMethodsQuery.mockReturnValue({
      isLoading: false,
      data: { items: [{ id: "m1", name: "Cash", status: "active" }] },
    });
    mockCustomersQuery.mockReturnValue({
      isLoading: false,
      data: { items: [{ id: "c1", name: "Acme Corp" }] },
    });
    mockFilesQuery.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { items: [SAMPLE_FILE] },
      refetch: vi.fn(),
    });
  });

  describe("happy paths", () => {
    it("asks for the currency only when there is more than one", () => {
      expect(renderModal(["BDT", "USD"])).toContain("settles only what is owed in the same currency");
      expect(renderModal(["BDT"])).not.toContain("settles only what is owed in the same currency");
      expect(renderModal()).toContain("Amount (BDT)");
    });

    it("renders searchable file picker with file number and title instead of a raw UUIDv7 input", () => {
      const html = renderModal();
      expect(html).toContain("Search files (optional)");
      expect(html).toContain("Linked file (optional)");
      expect(html).toContain("FILE-0001");
      expect(html).toContain("Chittagong Port Shipment");
      expect(html).not.toContain("UUIDv7 of related file");
    });

    it("parses valid positive payment and adjustment amounts", () => {
      expect(parsePaymentAmountInput("250.50", "BDT")).toEqual({ ok: true, minor: 25050 });
      expect(parseAdjustmentAmountInput("100", "credit", "BDT")).toEqual({
        ok: true,
        minor: -10000,
      });
    });
  });

  describe("edge cases", () => {
    it("takes today in Bangladesh, also between midnight and 6:00", () => {
      expect(todayIsoDate(new Date("2026-06-15T20:00:00.000Z"))).toBe("2026-06-16");
      expect(todayIsoDate(new Date("2026-06-15T17:59:00.000Z"))).toBe("2026-06-15");
    });

    it("hides the file picker when the user lacks office.ops.file.read", () => {
      mockCan.mockImplementation((perm: string) => perm !== "office.ops.file.read");
      const html = renderModal();
      expect(html).not.toContain("Search files (optional)");
      expect(html).not.toContain("Linked file (optional)");
      expect(html).toContain("Record payment");
    });

    it("keeps a chosen file when search results change and clears it when None is chosen", () => {
      const chosen = resolveSelectedFileOption(SAMPLE_FILE.id, [SAMPLE_FILE], null);
      expect(chosen).toEqual({
        id: SAMPLE_FILE.id,
        label: "FILE-0001 — Chittagong Port Shipment",
      });
      const optionsAfterSearchCleared = buildLinkedFileOptions([], chosen);
      expect(optionsAfterSearchCleared.some((o) => o.value === SAMPLE_FILE.id)).toBe(true);

      const cleared = resolveSelectedFileOption("", [SAMPLE_FILE], chosen);
      expect(cleared).toBeNull();
    });
  });

  describe("error cases", () => {
    it("reports 'Enter an amount' (not 'Enter a price') for empty payment and adjustment inputs", () => {
      expect(parsePaymentAmountInput("", "BDT")).toEqual({
        ok: false,
        message: "Enter an amount",
      });
      expect(parseAdjustmentAmountInput("   ", "charge", "BDT")).toEqual({
        ok: false,
        message: "Enter an amount",
      });
    });

    it("shows a non-blocking warning when files fail to load while keeping Record payment enabled", () => {
      mockFilesQuery.mockReturnValue({
        isLoading: false,
        isError: true,
        data: undefined,
        refetch: vi.fn(),
      });
      const html = renderModal();
      expect(html).toContain("Could not load files");
      expect(html).toContain("You can still record this payment without linking a file.");
      expect(html).toContain("Record payment");
      expect(html).toContain('type="date"');
      expect(html).toContain("max=");
    });
  });
});
