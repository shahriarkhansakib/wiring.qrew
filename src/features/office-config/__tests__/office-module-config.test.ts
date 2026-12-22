import React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createQueryClient, officeKeys, queryKeys } from "@/api";
import { AccessProvider } from "@/components/providers/AccessProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type {
  AccessScope,
  AccessSnapshotDto,
  OfficeModuleConfigDto,
  PermissionKey,
} from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import { filterSidebarItems } from "@/components/shell/sidebar-authz";
import { evaluateRoutePolicy, getRoutePolicy } from "@/lib/route-policies";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { SEED_IDS } from "@/lib/seed-ids";
import { ModuleStatusSection } from "../ModuleStatusSection";
import { OfficeModuleConfigView } from "../OfficeModuleConfigView";
import {
  buildConfigPayload,
  buildDraftFromConfig,
  diffModuleConfig,
  mapModuleConfigApiError,
  validateModuleConfigDraft,
} from "../module-config-helpers";

let activeSnapshot: AccessSnapshotDto | null = null;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/office-config/sst/chittagong-port-hub/orders-config",
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
  useCan: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
    evaluateCan(activeSnapshot, permission, scope, undefined, options),
}));

const TENANT_ID = SEED_IDS.tenant.sst;
const OFFICE_ID = SEED_IDS.office.chittagong;

function makeSnapshot(permissions: PermissionKey[]): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "1",
    subject: {
      userId: SEED_IDS.user.rafiq,
      email: "rafiq@sst.test",
      name: "Rafiqul Islam",
    },
    grants: [
      {
        scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
        permissions,
      },
      {
        scope: { type: "platform" },
        permissions,
      },
    ],
    entitlements: [],
    issuedAt: new Date(now - 60_000).toISOString(),
    expiresAt: new Date(now + 3_600_000).toISOString(),
  };
}

function makeOrdersConfig(overrides: Partial<OfficeModuleConfigDto> = {}): OfficeModuleConfigDto {
  return {
    tenantId: TENANT_ID,
    officeId: OFFICE_ID,
    moduleKey: "orders",
    config: { numbering: { prefix: "ORD-" }, defaultDeliveryFeeMinor: 5000 },
    version: 0,
    updatedAt: null,
    updatedBy: null,
    ...overrides,
  };
}

function renderWithProviders(ui: React.ReactElement, qc = createQueryClient()) {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(
        AccessProvider,
        null,
        React.createElement(UiFeedbackProvider, null, ui)
      )
    )
  );
}

describe("OfficeModuleConfigView & helpers", () => {
  describe("happy paths", () => {
    it("renders Orders configuration with Labels & Settings and Status tabs (status names on Status section)", () => {
      activeSnapshot = makeSnapshot(["office.settings.update"]);
      const qc = createQueryClient();
      qc.setQueryData(
        officeKeys.modules.config(TENANT_ID, OFFICE_ID, "orders"),
        makeOrdersConfig()
      );
      qc.setQueryData(officeKeys.settings.commerce(TENANT_ID, OFFICE_ID), {
        currency: "BDT",
        minorUnits: 2,
      });

      const html = renderWithProviders(
        React.createElement(OfficeModuleConfigView, {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          moduleKey: "orders",
          context: "office",
        }),
        qc
      );

      expect(html).toContain("Orders Configuration");
      expect(html).toContain("Labels &amp; Settings");
      expect(html).toContain(">Status<");
      expect(html).not.toContain("Status Names");
      expect(html).toContain("Order number prefix");
      expect(html).toContain("Default delivery fee (BDT)");
      expect(html).toContain("Version 0");
      expect(html).toContain("Save Changes");

      const statusHtml = renderWithProviders(
        React.createElement(ModuleStatusSection, {
          moduleKey: "orders",
          draft: buildDraftFromConfig(makeOrdersConfig(), 2),
          disabled: false,
          fieldErrors: {},
          onChange: vi.fn(),
        }),
        qc
      );
      expect(statusHtml).toContain("Status Names");
      expect(statusHtml).toContain("Pending");
      expect(statusHtml).toContain('placeholder="Pending"');
    });

    it("renders Products configuration in platform context with Product and Variant custom field tabs", () => {
      activeSnapshot = makeSnapshot(["platform.office.module.read", "platform.office.module.update"]);
      const qc = createQueryClient();
      qc.setQueryData(
        queryKeys.platform.tenants.officeModuleConfig(TENANT_ID, OFFICE_ID, "products"),
        {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          moduleKey: "products",
          config: {},
          version: 0,
          updatedAt: null,
          updatedBy: null,
        } satisfies OfficeModuleConfigDto
      );
      qc.setQueryData(
        queryKeys.platform.tenants.officeFieldDefinitions(TENANT_ID, OFFICE_ID, "product"),
        []
      );

      const html = renderWithProviders(
        React.createElement(OfficeModuleConfigView, {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          moduleKey: "products",
          context: "platform",
        }),
        qc
      );

      expect(html).toContain("Products Configuration");
      expect(html).toContain("Custom Fields");
      expect(html).toContain("Variant");
      expect(html).toContain("Add Field");
    });
  });

  describe("edge cases", () => {
    it("computes human-readable 409 conflict diffs and builds unified config payloads", () => {
      const baseline = makeOrdersConfig({ version: 0 });
      const latest = makeOrdersConfig({
        version: 1,
        config: {
          labels: { nav: "Shipments", "status.pending": "Queued" },
          numbering: { prefix: "SHP-" },
          defaultDeliveryFeeMinor: 8000,
        },
        updatedAt: "2026-03-01T10:00:00.000Z",
        updatedBy: SEED_IDS.user.sakib,
      });

      const diffs = diffModuleConfig(baseline, latest);
      expect(diffs.map((d) => d.field)).toEqual([
        "Navigation label",
        "Pending status label",
        "Order number prefix",
        "Default delivery fee (minor units)",
      ]);

      const draft = buildDraftFromConfig(latest, 2);
      expect(draft.defaultDeliveryFeeInput).toBe("80.00");
      expect(
        buildConfigPayload("orders", draft, { deliveryFeeMinor: 8000 })
      ).toEqual({
        labels: { nav: "Shipments", "status.pending": "Queued" },
        numbering: { prefix: "SHP-" },
        defaultDeliveryFeeMinor: 8000,
      });
    });

    it("builds, diffs, and clears config.numbering for expenses/wallets/finances/ops_files while preserving labels", () => {
      const expensesBaseline: OfficeModuleConfigDto = {
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        moduleKey: "expenses",
        config: { labels: { nav: "Claims" } },
        version: 1,
        updatedAt: null,
        updatedBy: null,
      };
      const expensesLatest: OfficeModuleConfigDto = {
        ...expensesBaseline,
        version: 2,
        config: {
          labels: { nav: "Claims" },
          numbering: { format: "EXP-{YYYY}-{SEQ:4}", resetPeriod: "yearly" },
        },
      };

      const diffs = diffModuleConfig(expensesBaseline, expensesLatest);
      expect(diffs.map((d) => d.field)).toEqual(["Number format", "Reset sequence"]);

      const draft = buildDraftFromConfig(expensesLatest);
      expect(draft.numberingFormat).toBe("EXP-{YYYY}-{SEQ:4}");
      expect(draft.numberingResetPeriod).toBe("yearly");
      expect(buildConfigPayload("expenses", draft)).toEqual({
        labels: { nav: "Claims" },
        numbering: { format: "EXP-{YYYY}-{SEQ:4}", resetPeriod: "yearly" },
      });

      // Clearing format & reset returns to defaults while preserving labels
      const clearedPayload = buildConfigPayload("expenses", {
        ...draft,
        numberingFormat: "",
        numberingPrefix: "",
        numberingResetPeriod: "never",
      });
      expect(clearedPayload).toEqual({ labels: { nav: "Claims" } });
    });

    it("renders the shared numbering editor with sequence note for expenses, wallets, finances, and ops_files", () => {
      activeSnapshot = makeSnapshot(["office.settings.update"]);
      for (const moduleKey of ["wallets", "expenses", "finances", "ops_files"] as const) {
        const qc = createQueryClient();
        qc.setQueryData(officeKeys.modules.config(TENANT_ID, OFFICE_ID, moduleKey), {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          moduleKey,
          config: {},
          version: 0,
          updatedAt: null,
          updatedBy: null,
        });
        const html = renderWithProviders(
          React.createElement(OfficeModuleConfigView, {
            tenantId: TENANT_ID,
            officeId: OFFICE_ID,
            moduleKey,
            context: "office",
          }),
          qc
        );
        expect(html).toContain("A new format applies from the next number and does not restart the sequence.");
        expect(html).toContain("Next number preview");
      }
    });
  });

  describe("error cases", () => {
    it("renders access denied without edit controls when permission is missing", () => {
      activeSnapshot = makeSnapshot([]);
      const html = renderWithProviders(
        React.createElement(OfficeModuleConfigView, {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          moduleKey: "inventory",
          context: "office",
        })
      );
      expect(html).toContain("Access denied");
    });

    it("maps 422 field errors and generic API errors cleanly", () => {
      const apiErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid input",
        details: [{ field: "config.numbering.prefix", message: "Invalid prefix" }],
      });
      expect(mapModuleConfigApiError(apiErr, "Fallback")).toEqual({
        formError: null,
        fieldErrors: { "config.numbering.prefix": "Invalid prefix" },
      });
      expect(mapModuleConfigApiError(new Error("boom"), "Fallback")).toEqual({
        formError: "Fallback",
        fieldErrors: {},
      });
    });

    it("blocks saving when numbering format or reset period is invalid", () => {
      const invalidDraft = buildDraftFromConfig({
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        moduleKey: "expenses",
        config: { numbering: { format: "EXP-{SEQ:4}", resetPeriod: "yearly" } },
        version: 0,
        updatedAt: null,
        updatedBy: null,
      });
      const result = validateModuleConfigDraft("expenses", invalidDraft, "USD");
      expect(result.fieldErrors["config.numbering.resetPeriod"]).toContain("{YYYY}");

      const missingSeq = validateModuleConfigDraft(
        "wallets",
        { ...invalidDraft, numberingFormat: "REQ-{YYYY}", numberingResetPeriod: "never" },
        "USD"
      );
      expect(missingSeq.fieldErrors["config.numbering.format"]).toContain("{SEQ}");
    });

    it("hides config page in sidebar and denies route when module is not granted", () => {
      const snapshot: AccessSnapshotDto = {
        ...makeSnapshot(["office.settings.update"]),
        entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: ["office_config", "products"] }],
      };

      const ordersPolicy = getRoutePolicy("office-config", "orders-config");
      expect(
        evaluateRoutePolicy(ordersPolicy, snapshot, { tenantId: TENANT_ID, officeId: OFFICE_ID })
      ).toEqual({ allowed: false, reason: "not-entitled" });

      const visible = filterSidebarItems(
        [
          {
            label: "Products",
            href: routes.officeConfig("sst" as TenantSlug, "chittagong-store" as OfficeSlug, "products-config"),
            icon: "layers",
            active: false,
            policy: getRoutePolicy("office-config", "products-config"),
          },
          {
            label: "Orders",
            href: routes.officeConfig("sst" as TenantSlug, "chittagong-store" as OfficeSlug, "orders-config"),
            icon: "invoice",
            active: false,
            policy: ordersPolicy,
          },
        ],
        snapshot,
        { tenantId: TENANT_ID, officeId: OFFICE_ID, deptId: "", userId: "" }
      );
      expect(visible.map((i) => i.label)).toEqual(["Products"]);
    });
  });
});
