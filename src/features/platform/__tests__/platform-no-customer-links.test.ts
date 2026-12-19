import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createQueryClient, queryKeys } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type {
  PaginatedPlatformTenantOfficesResponse,
  PaginatedPlatformTenantsResponse,
  PlatformSummaryDto,
  PlatformTenantListItemDto,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { PlansEntitlementsView } from "../PlansEntitlementsView";
import { PlatformArchiveView } from "../PlatformArchiveView";
import { PlatformBuildCoverageView } from "../PlatformBuildCoverageView";
import { PlatformOverviewView } from "../PlatformOverviewView";
import { PlatformTenantsView } from "../PlatformTenantsView";
import {
  resolveAdminOfficeConfigHref,
  resolveAdminTenantConfigHref,
} from "../platform-config-links";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/platform/tenants",
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: () => ({ allowed: true, reason: "granted" }),
  useAccess: () => ({ isLoading: false, snapshot: null }),
}));

const CUSTOMER_ROUTE_PREFIXES = [
  "/office-config",
  "/office-admin",
  "/office",
  "/tenant-super-admin",
  "/tenant",
  "/department",
  "/member",
] as const;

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

const SAMPLE_TENANTS: PaginatedPlatformTenantsResponse = {
  items: [SAMPLE_TENANT],
  meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
};

const SAMPLE_OFFICES: PaginatedPlatformTenantOfficesResponse = {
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

const SAMPLE_SUMMARY: PlatformSummaryDto = {
  tenants: { total: 1, active: 1, suspended: 0 },
  officeCount: 1,
  recentTenants: [
    {
      id: SEED_IDS.tenant.sst,
      name: "SST Logistics",
      slug: "sst",
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

function createPopulatedClient() {
  const client = createQueryClient();
  client.setQueryData(queryKeys.platform.summary(), SAMPLE_SUMMARY);
  client.setQueryData(queryKeys.platform.tenants.list(), SAMPLE_TENANTS);
  client.setQueryData(queryKeys.platform.tenants.offices(SEED_IDS.tenant.sst), SAMPLE_OFFICES);
  return client;
}

function renderPlatformView(element: React.ReactElement, client = createPopulatedClient()): string {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(UiFeedbackProvider, null, element)
    )
  );
}

function extractHrefs(html: string): string[] {
  const hrefs: string[] = [];
  const pattern = /href="([^"]+)"/g;
  let match: RegExpExecArray | null = pattern.exec(html);
  while (match !== null) {
    hrefs.push(match[1]);
    match = pattern.exec(html);
  }
  return hrefs;
}

function isCustomerRoute(href: string): boolean {
  return CUSTOMER_ROUTE_PREFIXES.some(
    (prefix) => href === prefix || href.startsWith(`${prefix}/`)
  );
}

function collectPlatformSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectPlatformSourceFiles(fullPath));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      files.push(fullPath);
    }
  }
  return files;
}

describe("Platform views never link to customer-only workspaces", () => {
  describe("happy paths", () => {
    it("renders platform-scoped links across platform views", () => {
      const overviewHtml = renderPlatformView(React.createElement(PlatformOverviewView));
      const tenantsHtml = renderPlatformView(React.createElement(PlatformTenantsView));
      const archiveHtml = renderPlatformView(React.createElement(PlatformArchiveView));
      const coverageHtml = renderPlatformView(React.createElement(PlatformBuildCoverageView));
      const plansHtml = renderPlatformView(React.createElement(PlansEntitlementsView));

      expect(overviewHtml).toContain('href="/platform/tenants"');
      expect(tenantsHtml).toContain('href="/platform/archive"');
      expect(archiveHtml).toContain('href="/platform/tenants"');
      expect(coverageHtml).toContain('href="/platform/overview"');
      expect(plansHtml).toContain("Plans &amp; Entitlements");
      expect(resolveAdminOfficeConfigHref("sst", "chittagong")).toBe(
        "/platform/tenants/sst/offices/chittagong/config"
      );
      expect(resolveAdminTenantConfigHref("sst")).toBe("/platform/tenants/sst/config");
    });
  });

  describe("edge cases", () => {
    it("keeps customer workspace entries in Build Coverage as non-link code blocks", () => {
      const coverageHtml = renderPlatformView(React.createElement(PlatformBuildCoverageView));
      const hrefs = extractHrefs(coverageHtml);
      expect(hrefs.some(isCustomerRoute)).toBe(false);
      expect(coverageHtml).toContain("/office-config/[tenantSlug]/[officeSlug]/fields");
    });

    it("does not emit customer links when tenants have zero offices or are suspended", () => {
      const client = createPopulatedClient();
      const suspendedTenant: PlatformTenantListItemDto = {
        ...SAMPLE_TENANT,
        status: "suspended",
        lifecycleStatus: "suspended",
        officeCount: 0,
      };
      client.setQueryData(queryKeys.platform.tenants.list(), {
        items: [suspendedTenant],
        meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      });
      client.setQueryData(queryKeys.platform.tenants.offices(suspendedTenant.id), {
        items: [],
        meta: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 },
      });

      const tenantsHtml = renderPlatformView(React.createElement(PlatformTenantsView), client);
      const archiveHtml = renderPlatformView(React.createElement(PlatformArchiveView), client);
      expect(extractHrefs(tenantsHtml).some(isCustomerRoute)).toBe(false);
      expect(extractHrefs(archiveHtml).some(isCustomerRoute)).toBe(false);
    });
  });

  describe("error cases", () => {
    it("fails if any rendered platform view emits an href to a customer-only route", () => {
      const views = [
        React.createElement(PlatformOverviewView),
        React.createElement(PlatformTenantsView),
        React.createElement(PlatformArchiveView),
        React.createElement(PlatformBuildCoverageView),
        React.createElement(PlansEntitlementsView),
      ];

      for (const view of views) {
        const html = renderPlatformView(view);
        const customerHrefs = extractHrefs(html).filter(isCustomerRoute);
        expect(customerHrefs).toEqual([]);
      }
    });

    it("fails if any platform feature source file calls a customer route builder or hardcodes a customer href", () => {
      const platformDir = path.resolve(__dirname, "..");
      const sourceFiles = collectPlatformSourceFiles(platformDir);
      const forbiddenRouteCall =
        /\broutes\.(officeConfig|officeAdmin|office|tenantSuperAdmin|tenant|department|member)\s*\(/;
      const forbiddenLiteralHref =
        /href\s*=\s*["'`]\/(office-config|office-admin|office|tenant-super-admin|tenant|department|member)(?:\/|["'`])/;

      for (const filePath of sourceFiles) {
        const content = fs.readFileSync(filePath, "utf8");
        expect(content, `${path.basename(filePath)} calls a customer route builder`).not.toMatch(
          forbiddenRouteCall
        );
        expect(content, `${path.basename(filePath)} hardcodes a customer href`).not.toMatch(
          forbiddenLiteralHref
        );
      }
    });
  });
});
