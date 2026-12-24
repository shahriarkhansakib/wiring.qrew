import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/api";
import { AccessProvider } from "@/components/providers/AccessProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { AccessScope, AccessSnapshotDto, OfficeDto, PermissionKey } from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import { TenantOfficesView } from "../TenantOfficesView";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";

let activeSnapshot: AccessSnapshotDto | null = null;

vi.mock("next/navigation", () => ({
  usePathname: () => "/tenant/sst/offices",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("@/components/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui")>();
  return {
    ...actual,
    DropdownMenu: ({ items }: { items: Array<{ id: string; label: string }> }) =>
      React.createElement(
        "ul",
        { "data-testid": "office-row-menu" },
        items.map((item) => React.createElement("li", { key: item.id }, item.label))
      ),
  };
});

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
  useAccess: () => ({ snapshot: activeSnapshot, isLoading: false }),
  useCan: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
    evaluateCan(activeSnapshot, permission, scope, undefined, options),
}));

function makeSnapshot(permissions: readonly PermissionKey[]): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "1.0.0",
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    subject: { userId: "019a0000-0000-7000-8000-000000000009", email: "u@qrew.io", name: "User" },
    grants: [
      {
        scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
        permissions: [...permissions],
      },
    ],
    entitlements: [
      {
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        modules: ["office_config"],
      },
    ],
  };
}

function renderOfficesView(permissions: readonly PermissionKey[] | null): string {
  activeSnapshot = permissions ? makeSnapshot(permissions) : null;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const offices: OfficeDto[] = [
    {
      id: OFFICE_ID,
      tenantId: TENANT_ID,
      name: "Chittagong Store",
      slug: "chittagong-store",
      status: "active",
      createdAt: "2026-03-01T10:00:00.000Z",
    },
  ];
  qc.setQueryData(queryKeys.tenant.offices.list(TENANT_ID), offices);
  qc.setQueryData(queryKeys.account.portal("sst"), {
    id: TENANT_ID,
    name: "SST",
    slug: "sst",
    status: "active",
  });

  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(
        AccessProvider,
        null,
        React.createElement(
          UiFeedbackProvider,
          null,
          React.createElement(TenantOfficesView, { tenantId: TENANT_ID, tenantSlug: "sst" })
        )
      )
    )
  );
}

describe("TenantOfficesView Configure menu gating", () => {
  it("shows Configure Office when office-config.overview policy passes and hides it when unauthorized or snapshot is missing", () => {
    const allowedHtml = renderOfficesView(["office.settings.update"]);
    expect(allowedHtml).toContain("Configure Office");
    expect(allowedHtml).not.toContain(OFFICE_ID);

    const deniedHtml = renderOfficesView(["office.commerce.product.read"]);
    expect(deniedHtml).not.toContain("Configure Office");

    const missingHtml = renderOfficesView(null);
    expect(missingHtml).not.toContain("Configure Office");
  });

  it("hides Configure Office when office_config module is missing", () => {
    activeSnapshot = {
      ...makeSnapshot(["office.settings.update"]),
      entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: [] }],
    };
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    qc.setQueryData(queryKeys.tenant.offices.list(TENANT_ID), [
      {
        id: OFFICE_ID,
        tenantId: TENANT_ID,
        name: "Chittagong Store",
        slug: "chittagong-store",
        status: "active",
        createdAt: "2026-03-01T10:00:00.000Z",
      },
    ]);
    qc.setQueryData(queryKeys.account.portal("sst"), {
      id: TENANT_ID,
      name: "SST",
      slug: "sst",
      status: "active",
    });
    const html = renderToStaticMarkup(
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(
          AccessProvider,
          null,
          React.createElement(
            UiFeedbackProvider,
            null,
            React.createElement(TenantOfficesView, { tenantId: TENANT_ID, tenantSlug: "sst" })
          )
        )
      )
    );
    expect(html).not.toContain("Configure Office");
  });
});
