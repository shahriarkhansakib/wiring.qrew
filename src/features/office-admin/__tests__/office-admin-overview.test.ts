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
    grants: [{ scope: { type: "tenant", tenantId: TENANT_ID }, permissions: [...permissions] }],
    entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: [...modules] }],
  };
}

describe("OfficeAdminOverviewView office_config gating", () => {
  it("links to Office Config Roles only when office_config and roles are both enabled", () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    qc.setQueryData(officeKeys.roles.list(OFFICE_ID), []);
    qc.setQueryData(officeKeys.roles.members(OFFICE_ID), []);

    activeSnapshot = makeSnapshot(
      ["office.role.read", "office.member.read", "office.settings.update"],
      ["office_config", "roles"]
    );
    const withConfig = renderToStaticMarkup(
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
    expect(withConfig).toContain('href="/office-config/sst/chittagong-port-hub/roles"');

    activeSnapshot = makeSnapshot(
      ["office.role.read", "office.member.read", "office.settings.update"],
      ["roles"]
    );
    const withoutConfig = renderToStaticMarkup(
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
    expect(withoutConfig).not.toContain("/office-config/");
  });
});
