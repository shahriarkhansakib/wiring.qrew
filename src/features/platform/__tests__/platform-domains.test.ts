import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { PlatformTenantDomainsResponse } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { PlatformDomainCard } from "../PlatformDomainCard";
import { PlatformTenantDomainsTab } from "../PlatformTenantDomainsTab";

const mockDomainsQuery = vi.fn();
const mockMutate = () => ({ mutateAsync: vi.fn(), isPending: false });

vi.mock("@/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api")>();
  return {
    ...actual,
    usePlatformTenantDomains: () => mockDomainsQuery(),
    useAddPlatformTenantDomain: () => mockMutate(),
    useCheckPlatformTenantDomain: () => mockMutate(),
    useSetPrimaryPlatformTenantDomain: () => mockMutate(),
    useRemovePlatformTenantDomain: () => mockMutate(),
    useUpdatePlatformTenantBrand: () => mockMutate(),
    useConfigurePlatformEmailSender: () => mockMutate(),
    useCheckPlatformEmailSender: () => mockMutate(),
  };
});

const SAMPLE_DATA: PlatformTenantDomainsResponse = {
  domains: [
    {
      id: "0195b000-0000-7000-8000-000000000011",
      tenantId: SEED_IDS.tenant.sst,
      hostname: "app.sst.com",
      status: "active",
      isPrimary: true,
      records: [
        {
          id: "dns-app.sst.com",
          category: "dns",
          recordType: "CNAME",
          host: "app.sst.com",
          value: "cname.vercel-dns.com",
          status: "verified",
          lastCheckedAt: "2026-12-01T08:00:00.000Z",
          errorMessage: null,
        },
        {
          id: "cert-app.sst.com",
          category: "certificate",
          recordType: "TXT",
          host: "_acme-challenge.app.sst.com",
          value: "qrew-tls-app-sst-com",
          status: "verified",
          lastCheckedAt: "2026-12-01T08:00:00.000Z",
          errorMessage: null,
        },
      ],
      lastCheckedAt: "2026-12-01T08:00:00.000Z",
      lastRecheckFailed: false,
      lastRecheckError: null,
      createdAt: "2026-12-01T08:00:00.000Z",
      updatedAt: "2026-12-01T08:00:00.000Z",
    },
  ],
  emailSender: {
    domain: "sst.com",
    fromAddress: "no-reply@sst.com",
    status: "verified",
    records: [],
    lastCheckedAt: "2026-12-01T08:00:00.000Z",
  },
  brand: {
    displayName: "SST Logistics",
    logoUrl: "https://cdn.sst.example/logo.png",
    iconUrl: "https://cdn.sst.example/icon.png",
  },
  inviteReadiness: {
    hasActiveDomain: true,
    emailVerified: true,
    ready: true,
  },
};

function renderTab(canManage: boolean): string {
  return renderToStaticMarkup(
    React.createElement(
      UiFeedbackProvider,
      null,
      React.createElement(PlatformTenantDomainsTab, {
        tenantId: SEED_IDS.tenant.sst,
        tenantName: "SST Logistics",
        canManage,
      })
    )
  );
}

describe("PlatformTenantDomainsTab", () => {
  beforeEach(() => {
    mockDomainsQuery.mockReset();
  });

  describe("happy paths", () => {
    it("renders domains, copyable DNS records, Vercel reminder, email sender, and brand preview", () => {
      mockDomainsQuery.mockReturnValue({
        isLoading: false,
        isError: false,
        data: SAMPLE_DATA,
        error: null,
        refetch: vi.fn(),
      });

      const html = renderTab(true);
      expect(html).toContain("Manual step required in Vercel");
      expect(html).toContain("app.sst.com");
      expect(html).toContain("cname.vercel-dns.com");
      expect(html).toContain("Copy");
      expect(html).toContain("Check now");
      expect(html).toContain("no-reply@sst.com");
      expect(html).toContain("SST Logistics");
      expect(html).not.toContain("Not ready for white-label invitations");
    });
  });

  describe("edge cases", () => {
    it("shows a failing recheck warning on an active domain without hiding it", () => {
      const failingDomain = {
        ...SAMPLE_DATA.domains[0],
        lastRecheckFailed: true,
        lastRecheckError: "DNS CNAME no longer points to cname.vercel-dns.com.",
      };
      const html = renderToStaticMarkup(
        React.createElement(PlatformDomainCard, {
          domain: failingDomain,
          canManage: true,
          isChecking: false,
          isSettingPrimary: false,
          isRemoving: false,
          onCheck: vi.fn(),
          onSetPrimary: vi.fn(),
          onRemove: vi.fn(),
        })
      );
      expect(html).toContain("app.sst.com");
      expect(html).toContain("active");
      expect(html).toContain("Recheck failing");
      expect(html).toContain("Scheduled recheck failed — address is still serving");
    });

    it("shows invite readiness warning and empty state when no domains are configured", () => {
      mockDomainsQuery.mockReturnValue({
        isLoading: false,
        isError: false,
        data: {
          ...SAMPLE_DATA,
          domains: [],
          emailSender: {
            domain: null,
            fromAddress: null,
            status: "unconfigured",
            records: [],
            lastCheckedAt: null,
          },
          inviteReadiness: { hasActiveDomain: false, emailVerified: false, ready: false },
        },
        error: null,
        refetch: vi.fn(),
      });

      const html = renderTab(true);
      expect(html).toContain("Not ready for white-label invitations");
      expect(html).toContain("No custom addresses yet");
    });
  });

  describe("error cases", () => {
    it("disables all write controls and shows read-only notice for a read-only admin", () => {
      mockDomainsQuery.mockReturnValue({
        isLoading: false,
        isError: false,
        data: SAMPLE_DATA,
        error: null,
        refetch: vi.fn(),
      });

      const html = renderTab(false);
      expect(html).toContain("Read-only access");
      expect(html).toContain("disabled");
    });

    it("shows retryable error alert on server failure", () => {
      mockDomainsQuery.mockReturnValue({
        isLoading: false,
        isError: true,
        data: undefined,
        error: new ApiError({ status: 500, code: "INTERNAL_ERROR", message: "Backend down" }),
        refetch: vi.fn(),
      });

      const html = renderTab(true);
      expect(html).toContain("Unable to load domains and branding");
      expect(html).toContain("Backend down");
      expect(html).toContain("Retry");
    });
  });
});
