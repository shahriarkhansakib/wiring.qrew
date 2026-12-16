import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api";
import { ShellLayoutProvider } from "@/components/providers/ShellLayoutProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { PlatformLandingDto, TenantLandingDto } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { PlatformLandingView } from "../PlatformLandingView";
import { TenantLandingRouteView } from "../TenantLandingRouteView";
import { TenantLandingView } from "../TenantLandingView";

const mockPlatformQuery = vi.fn();
const mockTenantQuery = vi.fn();

vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return {
    ...actual,
    usePlatformLanding: () => mockPlatformQuery(),
    useTenantLanding: (slug: string | undefined) => mockTenantQuery(slug),
    useAccessSnapshot: () => ({ data: undefined }),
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
    mockPlatformQuery.mockReset();
    mockTenantQuery.mockReset();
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
