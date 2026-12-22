import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api";
import { ShellLayoutProvider } from "@/components/providers/ShellLayoutProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type {
  AccessSnapshotDto,
  PlatformLandingDto,
  TenantLandingDto,
  TenantPortalSummaryDto,
} from "@/contracts";
import { landingHref, resolveLanding } from "@/lib/landing";
import { SEED_IDS } from "@/lib/seed-ids";
import { PlatformLandingView } from "../PlatformLandingView";
import { TenantLandingRouteView } from "../TenantLandingRouteView";
import { HttpTenantLandingView, TenantLandingView } from "../TenantLandingView";

const {
  mockApiMode,
  mockPlatformQuery,
  mockTenantQuery,
  mockPortalSummaryQuery,
  mockAccessSnapshotQuery,
} = vi.hoisted(() => ({
  mockApiMode: { current: "mock" as "mock" | "hybrid" | "http" },
  mockPlatformQuery: vi.fn(),
  mockTenantQuery: vi.fn(),
  mockPortalSummaryQuery: vi.fn(),
  mockAccessSnapshotQuery: vi.fn(),
}));

vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return {
    ...actual,
    get API_MODE() {
      return mockApiMode.current;
    },
    usePlatformLanding: (options?: { enabled?: boolean }) => mockPlatformQuery(options),
    useTenantLanding: (slug: string | undefined, options?: { enabled?: boolean }) =>
      mockTenantQuery(slug, options),
    useTenantPortalSummary: (slug: string, options?: { enabled?: boolean }) =>
      mockPortalSummaryQuery(slug, options),
    useAccessSnapshot: (options?: { enabled?: boolean }) => mockAccessSnapshotQuery(options),
    useClientHost: () => ({ kind: "qrew" }),
  };
});

vi.mock("@/components/providers/QrewThemeProvider", () => ({
  useQrewTheme: () => ({
    theme: { resolvedMode: "light" },
    governance: { effectiveFeatures: { allowModeSwitch: true } },
    togglePersonalMode: vi.fn(),
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/",
}));

vi.mock("@/components/shell/PersonaModal", () => ({
  DEMO_PERSONAS_ENABLED: true,
  useOpenPersonaModal: () => vi.fn(),
}));

const SAMPLE_PLATFORM: PlatformLandingDto = {
  brandName: "Qrew",
  domain: "qrew.com",
  heroTitle: "Hierarchical Multi-Tenant Access Control & Operations Mesh",
  highlights: [
    { title: "4 Isolated Tiers", subtitle: "Platform → Tenant → Office → Dept" },
    { title: "Contextual RBAC", subtitle: "Strict tier permission isolation" },
  ],
};

const SAMPLE_TENANT: TenantLandingDto = {
  id: SEED_IDS.tenant.sst,
  name: "SST Logistics",
  slug: "sst",
  status: "active",
  domain: "sst.com",
  lifecycleStatus: "Active",
  officeCount: 2,
  memberCount: 14,
  branding: {
    defaultPresetId: null,
    defaultMode: "auto",
    allowModeSwitch: true,
  },
  links: {
    adminPanelHref: "/tenant/sst/overview",
    officesHref: "/tenant/sst/offices",
    staffWorkspaceHref: `/member/${SEED_IDS.user.jack}/overview`,
    signInHref: "/sign-in",
    signUpHref: "/sign-up",
  },
};

const SAMPLE_PORTAL: TenantPortalSummaryDto = {
  id: SEED_IDS.tenant.sst,
  name: "Test Shop",
  slug: "test-shop",
  status: "active",
};

function renderWithProviders(ui: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(
      ShellLayoutProvider,
      null,
      React.createElement(UiFeedbackProvider, null, ui)
    )
  );
}

describe("Landing views", () => {
  beforeEach(() => {
    mockApiMode.current = "mock";
    mockPlatformQuery.mockReset();
    mockTenantQuery.mockReset();
    mockPortalSummaryQuery.mockReset();
    mockAccessSnapshotQuery.mockReset();
    mockPortalSummaryQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: undefined,
      error: null,
      refetch: vi.fn(),
    });
    mockAccessSnapshotQuery.mockReturnValue({ data: undefined });
  });

  describe("happy paths", () => {
    it("renders platform landing title, domain, and highlights from query data", () => {
      mockPlatformQuery.mockReturnValue({
        isPending: false,
        isError: false,
        data: SAMPLE_PLATFORM,
        error: null,
        refetch: vi.fn(),
      });

      const html = renderWithProviders(React.createElement(PlatformLandingView));
      expect(html).toContain("url: qrew.com");
      expect(html).toContain("Hierarchical Multi-Tenant Access Control");
      expect(html).toContain("4 Isolated Tiers");
      expect(html).toContain("Launch Demo Platform");
    });

    it("renders tenant landing branding, counts, and workspace links", () => {
      const html = renderWithProviders(
        React.createElement(TenantLandingView, { landing: SAMPLE_TENANT })
      );
      expect(html).toContain("SST Logistics Operations Portal");
      expect(html).toContain("url: sst.com");
      expect(html).toContain("2 Offices");
      expect(html).toContain("14 Members");
      expect(html).toContain('href="/tenant/sst/overview"');
    });
  });

  describe("edge cases", () => {
    it("shows empty state when platform highlights are empty and singular labels for 1 branch / 1 member", () => {
      mockPlatformQuery.mockReturnValue({
        isPending: false,
        isError: false,
        data: { ...SAMPLE_PLATFORM, highlights: [] },
        error: null,
        refetch: vi.fn(),
      });

      const platformHtml = renderWithProviders(React.createElement(PlatformLandingView));
      expect(platformHtml).toContain("No platform highlights published");

      const singularHtml = renderWithProviders(
        React.createElement(TenantLandingView, {
          landing: {
            ...SAMPLE_TENANT,
            officeCount: 1,
            memberCount: 1,
            branding: { ...SAMPLE_TENANT.branding, allowModeSwitch: false },
          },
        })
      );
      expect(singularHtml).toContain("1 Office");
      expect(singularHtml).toContain("1 Member");
      expect(singularHtml).not.toContain("landing-theme-toggle");
    });

    it("renders loading skeletons while queries are pending", () => {
      mockPlatformQuery.mockReturnValue({
        isPending: true,
        isError: false,
        data: undefined,
        error: null,
        refetch: vi.fn(),
      });
      mockTenantQuery.mockReturnValue({
        isPending: true,
        isError: false,
        data: undefined,
        error: null,
        refetch: vi.fn(),
      });

      const platformHtml = renderWithProviders(React.createElement(PlatformLandingView));
      expect(platformHtml).toContain("Loading platform landing");

      const tenantHtml = renderWithProviders(
        React.createElement(TenantLandingRouteView, { tenantSlug: "sst" })
      );
      expect(tenantHtml).toContain("Loading tenant landing");
    });
  });

  describe("error cases", () => {
    it("renders RouteNotFound when tenant landing query fails with 404", () => {
      mockTenantQuery.mockReturnValue({
        isPending: false,
        isError: true,
        data: undefined,
        error: new ApiError({ status: 404, code: "TENANT_NOT_FOUND", message: "Not found" }),
        refetch: vi.fn(),
      });

      const html = renderWithProviders(
        React.createElement(TenantLandingRouteView, { tenantSlug: "unknown-org" })
      );
      expect(html).toContain("Tenant not found");
    });

    it("renders inline danger alert with Retry on server error", () => {
      mockTenantQuery.mockReturnValue({
        isPending: false,
        isError: true,
        data: undefined,
        error: new ApiError({
          status: 500,
          code: "INTERNAL_ERROR",
          message: "Service unavailable",
        }),
        refetch: vi.fn(),
      });

      const html = renderWithProviders(
        React.createElement(TenantLandingRouteView, { tenantSlug: "sst" })
      );
      expect(html).toContain("Unable to load tenant portal");
      expect(html).toContain("Service unavailable");
      expect(html).toContain("Retry");
    });
  });
});

describe("Landing views (http mode)", () => {
  beforeEach(() => {
    mockApiMode.current = "http";
    mockPlatformQuery.mockReset();
    mockTenantQuery.mockReset();
    mockPortalSummaryQuery.mockReset();
    mockAccessSnapshotQuery.mockReset();
    mockPlatformQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: undefined,
      error: null,
      refetch: vi.fn(),
    });
    mockTenantQuery.mockReturnValue({
      isPending: false,
      isError: false,
      data: undefined,
      error: null,
      refetch: vi.fn(),
    });
    mockAccessSnapshotQuery.mockReturnValue({ data: undefined });
  });

  describe("happy paths", () => {
    it("renders static public landing at / with Sign in and Sign up without calling landing API", () => {
      const html = renderWithProviders(React.createElement(PlatformLandingView));
      expect(mockPlatformQuery).toHaveBeenCalledWith({ enabled: false });
      expect(mockAccessSnapshotQuery).toHaveBeenCalledWith({ enabled: true });
      expect(html).toContain("Qrew");
      expect(html).toContain('href="/sign-in"');
      expect(html).toContain('href="/sign-up"');
      expect(html).not.toContain("Launch Demo Platform");
    });

    it("renders tenant portal landing from GET /api/v1/t/{slug} with Sign in link to /t/{slug}/sign-in", () => {
      mockPortalSummaryQuery.mockReturnValue({
        isPending: false,
        isError: false,
        data: SAMPLE_PORTAL,
        error: null,
        refetch: vi.fn(),
      });

      const html = renderWithProviders(
        React.createElement(TenantLandingRouteView, { tenantSlug: "test-shop" })
      );
      expect(mockPortalSummaryQuery).toHaveBeenCalledWith("test-shop", { enabled: true });
      expect(mockTenantQuery).toHaveBeenCalledWith("test-shop", { enabled: false });
      expect(html).toContain("Test Shop");
      expect(html).toContain('href="/t/test-shop/sign-in"');
    });
  });

  describe("edge cases", () => {
    it("resolves signed-in universal users at / to /platform/overview (admin) or /account/hub (standard)", () => {
      const adminSnapshot: AccessSnapshotDto = {
        catalogVersion: "1",
        subject: { userId: SEED_IDS.user.sakib, email: "sakib@qrew.io", name: "Sakib" },
        issuedAt: "2026-01-01T00:00:00.000Z",
        expiresAt: "2026-01-01T01:00:00.000Z",
        grants: [{ scope: { type: "platform" }, permissions: ["platform.tenant.read"] }],
        entitlements: [],
      };
      const userSnapshot: AccessSnapshotDto = {
        catalogVersion: "1",
        subject: { userId: SEED_IDS.user.jack, email: "jack@sst.com", name: "Jack" },
        issuedAt: "2026-01-01T00:00:00.000Z",
        expiresAt: "2026-01-01T01:00:00.000Z",
        grants: [],
        entitlements: [],
      };

      expect(landingHref(resolveLanding({ entry: "universal", snapshot: adminSnapshot }))).toBe(
        "/platform/overview"
      );
      expect(landingHref(resolveLanding({ entry: "universal", snapshot: userSnapshot }))).toBe(
        "/account/hub"
      );
    });

    it("renders suspended notice on HttpTenantLandingView when portal status is suspended", () => {
      const html = renderWithProviders(
        React.createElement(HttpTenantLandingView, {
          portal: { ...SAMPLE_PORTAL, status: "suspended" },
        })
      );
      expect(html).toContain("Test Shop");
      expect(html).toContain("suspended");
      expect(html).toContain('href="/t/test-shop/sign-in"');
    });
  });

  describe("error cases", () => {
    it("renders RouteNotFound only on 404 from tenant portal summary", () => {
      mockPortalSummaryQuery.mockReturnValue({
        isPending: false,
        isError: true,
        data: undefined,
        error: new ApiError({ status: 404, code: "TENANT_NOT_FOUND", message: "Not found" }),
        refetch: vi.fn(),
      });

      const html = renderWithProviders(
        React.createElement(TenantLandingRouteView, { tenantSlug: "missing-slug" })
      );
      expect(html).toContain("Tenant not found");
    });

    it("renders retryable Alert on 500 or network error instead of Tenant not found", () => {
      mockPortalSummaryQuery.mockReturnValue({
        isPending: false,
        isError: true,
        data: undefined,
        error: new ApiError({ status: 500, code: "INTERNAL_ERROR", message: "Server error" }),
        refetch: vi.fn(),
      });

      const html500 = renderWithProviders(
        React.createElement(TenantLandingRouteView, { tenantSlug: "test-shop" })
      );
      expect(html500).toContain("Unable to load tenant portal");
      expect(html500).toContain("Retry");
      expect(html500).not.toContain("Tenant not found");

      mockPortalSummaryQuery.mockReturnValue({
        isPending: false,
        isError: true,
        data: undefined,
        error: new ApiError({ status: 0, code: "NETWORK_ERROR", message: "Network error" }),
        refetch: vi.fn(),
      });

      const htmlNet = renderWithProviders(
        React.createElement(TenantLandingRouteView, { tenantSlug: "test-shop" })
      );
      expect(htmlNet).toContain("Unable to load tenant portal");
      expect(htmlNet).toContain("Retry");
      expect(htmlNet).not.toContain("Tenant not found");
    });
  });
});
