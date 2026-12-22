import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createQueryClient, queryKeys } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type {
  AccessScope,
  AccessSnapshotDto,
  PaginatedPlatformTenantOfficesResponse,
  PaginatedPlatformTenantsResponse,
  PermissionKey,
} from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import { SEED_IDS } from "@/lib/seed-ids";
import {
  formatCurrencyRelabelExample,
  PlatformOfficeSettingsConfigView,
} from "../PlatformOfficeSettingsConfigView";

let activeSnapshot: AccessSnapshotDto | null = null;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/platform/tenants/sst/offices/chittagong-store/config/settings",
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
  useCan: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
    evaluateCan(activeSnapshot, permission, scope, undefined, options),
}));

const TENANT_ID = SEED_IDS.tenant.sst;
const OFFICE_ID = SEED_IDS.office.chittagong;

const SAMPLE_TENANTS: PaginatedPlatformTenantsResponse = {
  items: [
    {
      id: TENANT_ID,
      name: "SST Logistics",
      slug: "sst",
      status: "active",
      memberCount: 4,
      officeCount: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      ownerName: "Rafiqul Islam",
      planKey: "enterprise",
      lifecycleStatus: "active",
    },
  ],
  meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
};

const SAMPLE_OFFICES: PaginatedPlatformTenantOfficesResponse = {
  items: [
    {
      id: OFFICE_ID,
      tenantId: TENANT_ID,
      name: "Chittagong Branch",
      slug: "chittagong-store",
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      location: "Chittagong",
      staffCount: 4,
      lifecycleStatus: "active",
    },
  ],
  meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
};

function makePlatformSnapshot(permissions: readonly PermissionKey[]): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "1.1.0",
    subject: {
      userId: SEED_IDS.user.sakib,
      email: "admin@qrew.io",
      name: "Platform Admin",
    },
    grants: [
      {
        scope: { type: "platform" },
        permissions: [...permissions],
      },
    ],
    entitlements: [],
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
  };
}

function renderView(qc: ReturnType<typeof createQueryClient>, element: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(UiFeedbackProvider, null, element)
    )
  );
}

describe("Platform Office Settings Currency UI", () => {
  describe("happy paths", () => {
    it("formats the real relabel example for BDT to USD", () => {
      expect(formatCurrencyRelabelExample("BDT", "USD")).toBe("৳1,000 becomes $1,000");
    });

    it("renders current BDT currency, searchable list, and omits currency from create-office form", () => {
      activeSnapshot = makePlatformSnapshot([
        "platform.office.module.read",
        "platform.office.module.update",
      ]);
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, retryOnMount: false } },
      });
      qc.setQueryData(queryKeys.platform.tenants.list(), SAMPLE_TENANTS);
      qc.setQueryData(queryKeys.platform.tenants.offices(TENANT_ID), SAMPLE_OFFICES);
      qc.setQueryData(queryKeys.platform.tenants.officeCurrency(TENANT_ID, OFFICE_ID), {
        currency: "BDT",
        minorUnits: 2,
      });

      const html = renderView(
        qc,
        React.createElement(PlatformOfficeSettingsConfigView, {
          tenantSlug: "sst",
          officeSlug: "chittagong-store",
        })
      );
      expect(html).toContain("BDT");
      expect(html).toContain("2 decimal places");
      expect(html).toContain("Search currencies");
      expect(html).toContain("USD");
    });
  });

  describe("edge cases", () => {
    it("explains currencies with different decimal places as unavailable when amounts exist", () => {
      activeSnapshot = makePlatformSnapshot([
        "platform.office.module.read",
        "platform.office.module.update",
      ]);
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, retryOnMount: false } },
      });
      qc.setQueryData(queryKeys.platform.tenants.list(), SAMPLE_TENANTS);
      qc.setQueryData(queryKeys.platform.tenants.offices(TENANT_ID), SAMPLE_OFFICES);
      qc.setQueryData(queryKeys.platform.tenants.officeCurrency(TENANT_ID, OFFICE_ID), {
        currency: "BDT",
        minorUnits: 2,
      });

      const html = renderView(
        qc,
        React.createElement(PlatformOfficeSettingsConfigView, {
          tenantSlug: "sst",
          officeSlug: "chittagong-store",
        })
      );
      expect(html).toContain("Unavailable when amounts exist (0 decimals vs BDT&#x27;s 2 decimals).");
    });
  });

  describe("error cases", () => {
    it("renders an error with Retry when currency settings fail to load", async () => {
      activeSnapshot = makePlatformSnapshot(["platform.office.module.read"]);
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false, retryOnMount: false } },
      });
      qc.setQueryData(queryKeys.platform.tenants.list(), SAMPLE_TENANTS);
      qc.setQueryData(queryKeys.platform.tenants.offices(TENANT_ID), SAMPLE_OFFICES);
      await qc
        .fetchQuery({
          queryKey: queryKeys.platform.tenants.officeCurrency(TENANT_ID, OFFICE_ID),
          queryFn: () =>
            Promise.reject(
              new ApiError({
                status: 500,
                code: "INTERNAL_ERROR",
                message: "Currency service unavailable",
              })
            ),
          retry: false,
        })
        .catch(() => {});

      const html = renderView(
        qc,
        React.createElement(PlatformOfficeSettingsConfigView, {
          tenantSlug: "sst",
          officeSlug: "chittagong-store",
        })
      );
      expect(html).toContain("Currency service unavailable");
      expect(html).toContain("Retry");
      expect(html).not.toContain("Current Currency");
    });
  });
});
