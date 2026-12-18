import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, createQueryClient, queryKeys } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type {
  PaginatedPlatformTenantOfficesResponse,
  PaginatedPlatformTenantsResponse,
  PlatformTenantListItemDto,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { PlatformArchiveView } from "../PlatformArchiveView";
import { QueryErrorAlert } from "../PlatformTenantListStates";
import { PlatformTenantsView } from "../PlatformTenantsView";
import { OwnerProfileModal } from "../TenantInfoAndDeleteModals";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/platform/tenants",
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: () => ({ allowed: true, reason: "granted" }),
}));

const SAMPLE_TENANT: PlatformTenantListItemDto = {
  id: SEED_IDS.tenant.sst,
  name: "SST Logistics",
  slug: "sst",
  status: "active",
  memberCount: 4,
  officeCount: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  ownerName: "Rafiqul Islam",
  planKey: "enterprise",
  lifecycleStatus: "active",
};

const SAMPLE_PAGINATED_TENANTS: PaginatedPlatformTenantsResponse = {
  items: [SAMPLE_TENANT],
  meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
};

const SAMPLE_PAGINATED_OFFICES: PaginatedPlatformTenantOfficesResponse = {
  items: [
    {
      id: SEED_IDS.office.chittagong,
      tenantId: SEED_IDS.tenant.sst,
      name: "Chittagong Port Hub",
      slug: "chittagong-port-hub",
      status: "active",
      createdAt: "2026-01-02T00:00:00.000Z",
      location: "Chittagong",
      staffCount: 4,
      lifecycleStatus: "active",
    },
  ],
  meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
};

function renderWithProviders(element: React.ReactElement, client: QueryClient = createQueryClient()): string {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(UiFeedbackProvider, null, element)
    )
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("PlatformTenantsView and PlatformArchiveView", () => {
  describe("happy paths", () => {
    it("renders PlatformTenantsView loading skeleton and header without legacy store", () => {
      const html = renderWithProviders(React.createElement(PlatformTenantsView));
      expect(html).toContain("All Tenants");
      expect(html).toContain("Create Tenant");
      expect(html).toContain("Loading tenants");
    });

    it("renders paginated tenants and nested offices from the query cache", () => {
      const client = createQueryClient();
      client.setQueryData(queryKeys.platform.tenants.list(), SAMPLE_PAGINATED_TENANTS);
      client.setQueryData(
        queryKeys.platform.tenants.offices(SEED_IDS.tenant.sst),
        SAMPLE_PAGINATED_OFFICES
      );
      const html = renderWithProviders(React.createElement(PlatformTenantsView), client);
      expect(html).toContain("SST Logistics");
      expect(html).toContain("Rafiqul Islam");
      expect(html).toContain("Chittagong Port Hub");
      expect(html).toContain("1 Tenant");
      expect(html).toContain("Admin office configuration is coming");
      expect(html).toContain("Admin tenant configuration is coming");
      expect(html).not.toContain("/office-config/");
    });

    it("links tenant and office gear icons to admin config routes when resolvers return them", () => {
      const client = createQueryClient();
      client.setQueryData(queryKeys.platform.tenants.list(), SAMPLE_PAGINATED_TENANTS);
      client.setQueryData(
        queryKeys.platform.tenants.offices(SEED_IDS.tenant.sst),
        SAMPLE_PAGINATED_OFFICES
      );
      const html = renderWithProviders(
        React.createElement(PlatformTenantsView, {
          resolveTenantConfigHref: (tenantSlug) => `/platform/tenants/${tenantSlug}/config`,
          resolveOfficeConfigHref: (tenantSlug, officeSlug) =>
            `/platform/tenants/${tenantSlug}/offices/${officeSlug}/config`,
        }),
        client
      );
      expect(html).toContain('href="/platform/tenants/sst/config"');
      expect(html).toContain('href="/platform/tenants/sst/offices/chittagong-port-hub/config"');
      expect(html).not.toContain("/office-config/");
    });

    it("renders PlatformArchiveView loading state and Active Tenants link", () => {
      const html = renderWithProviders(React.createElement(PlatformArchiveView));
      expect(html).toContain("Archived Organizations");
      expect(html).toContain("Active Tenants");
    });

    it("renders suspended tenants from the paginated cache in PlatformArchiveView", () => {
      const client = createQueryClient();
      client.setQueryData(queryKeys.platform.tenants.list(), {
        items: [{ ...SAMPLE_TENANT, status: "suspended", lifecycleStatus: "suspended" }],
        meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      });
      const html = renderWithProviders(React.createElement(PlatformArchiveView), client);
      expect(html).toContain("SST Logistics");
      expect(html).toContain("1 Archived Organization");
    });
  });

  describe("edge cases", () => {
    it("renders a tenant-level config entry for tenants with zero offices and for suspended tenants", () => {
      const client = createQueryClient();
      const zeroOfficeTenant: PlatformTenantListItemDto = {
        ...SAMPLE_TENANT,
        officeCount: 0,
      };
      const suspendedTenant: PlatformTenantListItemDto = {
        ...SAMPLE_TENANT,
        id: "01900000-0000-7000-8000-000000000999",
        slug: "suspended-co",
        name: "Suspended Co",
        status: "suspended",
        lifecycleStatus: "suspended",
        officeCount: 0,
      };
      client.setQueryData(queryKeys.platform.tenants.list(), {
        items: [zeroOfficeTenant, suspendedTenant],
        meta: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      });
      client.setQueryData(queryKeys.platform.tenants.offices(zeroOfficeTenant.id), {
        items: [],
        meta: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 },
      });
      client.setQueryData(queryKeys.platform.tenants.offices(suspendedTenant.id), {
        items: [],
        meta: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 },
      });

      const disabledHtml = renderWithProviders(React.createElement(PlatformTenantsView), client);
      expect(disabledHtml).toContain("Admin tenant configuration is coming");

      const linkedHtml = renderWithProviders(
        React.createElement(PlatformTenantsView, {
          resolveTenantConfigHref: (tenantSlug) => `/platform/tenants/${tenantSlug}/config`,
        }),
        client
      );
      expect(linkedHtml).toContain('href="/platform/tenants/sst/config"');
    });

    it("renders archive search input with accessible label", () => {
      const html = renderWithProviders(React.createElement(PlatformArchiveView));
      expect(html).toContain('id="archive-search-input"');
      expect(html).toContain("0 Archived Organizations");
    });

    it("shows placeholder planKey in mock mode and hides it as em-dash in http mode", async () => {
      const mockHtml = renderWithProviders(
        React.createElement(OwnerProfileModal, { tenant: SAMPLE_TENANT, onClose: vi.fn() })
      );
      expect(mockHtml).toContain("enterprise");

      vi.resetModules();
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
      const [
        { QueryClientProvider: FreshQueryClientProvider },
        { createQueryClient: freshCreateQueryClient, queryKeys: freshQueryKeys },
        { UiFeedbackProvider: FreshUiFeedbackProvider },
        { OwnerProfileModal: HttpOwnerProfileModal },
        { PlatformArchiveView: HttpPlatformArchiveView },
        { PlatformTenantsView: HttpPlatformTenantsView },
      ] = await Promise.all([
        import("@tanstack/react-query"),
        import("@/api"),
        import("@/components/providers/UiFeedbackProvider"),
        import("../TenantInfoAndDeleteModals"),
        import("../PlatformArchiveView"),
        import("../PlatformTenantsView"),
      ]);

      const httpClient = freshCreateQueryClient();
      httpClient.setQueryData(freshQueryKeys.platform.tenants.list(), {
        items: [{ ...SAMPLE_TENANT, status: "suspended", lifecycleStatus: "suspended" }],
        meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      });
      httpClient.setQueryData(
        freshQueryKeys.platform.tenants.offices(SEED_IDS.tenant.sst),
        SAMPLE_PAGINATED_OFFICES
      );

      const renderFresh = (element: React.ReactElement) =>
        renderToStaticMarkup(
          React.createElement(
            FreshQueryClientProvider,
            { client: httpClient },
            React.createElement(FreshUiFeedbackProvider, null, element)
          )
        );

      const httpHtml = renderFresh(
        React.createElement(HttpOwnerProfileModal, { tenant: SAMPLE_TENANT, onClose: vi.fn() })
      );
      expect(httpHtml).not.toContain(">enterprise<");
      expect(httpHtml).toContain("—");

      const archiveHtml = renderFresh(React.createElement(HttpPlatformArchiveView));
      expect(archiveHtml).toContain("Plan: —");
      expect(archiveHtml).not.toContain("Plan: enterprise");

      const tenantsHtml = renderFresh(React.createElement(HttpPlatformTenantsView));
      expect(tenantsHtml).toContain("Admin office configuration is coming");
      expect(tenantsHtml).toContain("Admin tenant configuration is coming");
      expect(tenantsHtml).not.toContain("/office-config/sst/chittagong-port-hub/fields");
      expect(tenantsHtml).not.toContain("/office-config/sst/chittagong-port-hub/roles");
    });
  });

  describe("error cases", () => {
    it("renders without throwing when query cache has no initial data", () => {
      expect(() => renderWithProviders(React.createElement(PlatformTenantsView))).not.toThrow();
      expect(() => renderWithProviders(React.createElement(PlatformArchiveView))).not.toThrow();
    });

    it("renders an error alert with Retry rather than a blank screen on load failure, and hides Retry on 403", () => {
      const errHtml = renderWithProviders(
        React.createElement(QueryErrorAlert, {
          error: new Error("Invalid server response"),
          resource: "tenants",
          onRetry: vi.fn(),
          retrying: false,
        })
      );
      expect(errHtml).toContain("Couldn&#x27;t load tenants");
      expect(errHtml).toContain("Invalid server response");
      expect(errHtml).toContain("Retry");

      const forbiddenHtml = renderWithProviders(
        React.createElement(QueryErrorAlert, {
          error: new ApiError({ status: 403, code: "FORBIDDEN", message: "Forbidden" }),
          resource: "tenants",
          onRetry: vi.fn(),
          retrying: false,
        })
      );
      expect(forbiddenHtml).toContain("don&#x27;t have access to tenants");
      expect(forbiddenHtml).not.toContain("Retry");
    });
  });
});
