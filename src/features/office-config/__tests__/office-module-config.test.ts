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
import { SEED_IDS } from "@/lib/seed-ids";
import { OfficeModuleConfigView } from "../OfficeModuleConfigView";
import {
  buildDraftFromConfig,
  buildLabelsPayload,
  diffModuleConfig,
  mapModuleConfigApiError,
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
    version: 1,
    labels: {},
    effectiveLabels: {
      navLabel: "Orders",
      singular: "Order",
      plural: "Orders",
      statusLabels: {
        pending: "Pending",
        confirmed: "Confirmed",
        shipped: "Shipped",
        delivered: "Delivered",
        cancelled: "Cancelled",
      },
    },
    settings: { numberPrefix: "ORD-", defaultDeliveryFeeMinor: 5000 },
    customFieldEntities: [],
    updatedAt: "2026-03-01T10:00:00.000Z",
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
    it("renders Orders configuration with labels, status labels, and orders settings", () => {
      activeSnapshot = makeSnapshot(["office.settings.manage"]);
      const qc = createQueryClient();
      qc.setQueryData(
        officeKeys.modules.config(TENANT_ID, OFFICE_ID, "orders"),
        makeOrdersConfig()
      );
      qc.setQueryData(officeKeys.settings.detail(OFFICE_ID), {
        officeId: OFFICE_ID,
        currency: "BDT",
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
      expect(html).toContain("Status labels");
      expect(html).toContain("Order number prefix");
      expect(html).toContain("Default delivery fee (BDT)");
      expect(html).toContain("Save Changes");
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
          version: 1,
          labels: {},
          effectiveLabels: {
            navLabel: "Products",
            singular: "Product",
            plural: "Products",
            statusLabels: {},
          },
          settings: {},
          customFieldEntities: ["product", "variant"],
          updatedAt: "2026-03-01T10:00:00.000Z",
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
    it("computes human-readable 409 conflict diffs and builds clean label payloads", () => {
      const baseline = makeOrdersConfig({ version: 1 });
      const latest = makeOrdersConfig({
        version: 2,
        labels: { navLabel: "Shipments", statusLabels: { pending: "Queued" } },
        settings: { numberPrefix: "SHP-", defaultDeliveryFeeMinor: 8000 },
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
      expect(buildLabelsPayload("orders", draft)).toEqual({
        navLabel: "Shipments",
        statusLabels: { pending: "Queued" },
      });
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
        details: [{ field: "settings.numberPrefix", message: "Invalid prefix" }],
      });
      expect(mapModuleConfigApiError(apiErr, "Fallback")).toEqual({
        formError: null,
        fieldErrors: { "settings.numberPrefix": "Invalid prefix" },
      });
      expect(mapModuleConfigApiError(new Error("boom"), "Fallback")).toEqual({
        formError: "Fallback",
        fieldErrors: {},
      });
    });
  });
});
