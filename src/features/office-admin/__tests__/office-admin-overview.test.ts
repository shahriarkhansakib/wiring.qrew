import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { officeKeys } from "@/api";
import { AccessProvider } from "@/components/providers/AccessProvider";
import type { AccessScope, AccessSnapshotDto, PermissionKey } from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import { OfficeAdminOverviewView } from "../OfficeAdminOverviewView";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";

let activeSnapshot: AccessSnapshotDto | null = null;

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
  useAccess: () => ({
    snapshot: activeSnapshot,
    isLoading: false,
    isError: false,
    error: null,
    can: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
      evaluateCan(activeSnapshot, permission, scope, undefined, options),
    canAny: () => false,
    refetch: vi.fn(),
    signInTenantSlug: undefined,
  }),
  useCan: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
    evaluateCan(activeSnapshot, permission, scope, undefined, options),
}));

function makeSnapshot(
  permissions: readonly PermissionKey[],
  modules: readonly string[]
): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "1.0.0",
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    subject: {
      userId: "019a0000-0000-7000-8000-000000000009",
      email: "admin@qrew.io",
      name: "Admin",
    },
    grants: [{ scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID }, permissions: [...permissions] }],
    entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: [...modules] }],
  };
}

describe("OfficeAdminOverviewView links without office_config", () => {
  describe("happy paths", () => {
    it("links to Office Admin Roles and Staffs Management without requiring office_config", () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      });
      qc.setQueryData(officeKeys.roles.list(OFFICE_ID), []);
      qc.setQueryData(officeKeys.roles.members(OFFICE_ID), []);
      qc.setQueryData(officeKeys.settings.delivery(OFFICE_ID), {
        officeId: OFFICE_ID,
        currency: "BDT",
        webOrders: { enabled: true, feeType: "flat", flatFeeMinor: 6000, freeAboveMinor: null },
        staffOrders: { enabled: false, feeType: "disabled", flatFeeMinor: 0, freeAboveMinor: null },
        updatedAt: new Date().toISOString(),
      });
      qc.setQueryData(officeKeys.settings.payment(OFFICE_ID), {
        officeId: OFFICE_ID,
        cashOnDeliveryEnabled: true,
        cashOnDeliveryInstructions: "",
        onlinePaymentsEnabled: false,
        updatedAt: new Date().toISOString(),
      });

      activeSnapshot = makeSnapshot(
        ["office.role.read", "office.member.read"],
        ["members", "roles"]
      );
      const html = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(
            AccessProvider,
            null,
            React.createElement(OfficeAdminOverviewView, {
              tenantId: TENANT_ID,
              officeId: OFFICE_ID,
              tenantSlug: "sst",
              officeSlug: "chittagong-port-hub",
            })
          )
        )
      );
      expect(html).toContain('href="/office-admin/sst/chittagong-port-hub/roles"');
      expect(html).toContain('href="/office-admin/sst/chittagong-port-hub/staffs-management"');
      expect(html).not.toContain("/office-config/");
      // Settings is off, so its pages are neither linked nor read.
      expect(html).not.toContain("delivery-settings");
      expect(html).not.toContain("payment-settings");
    });
  });
});
