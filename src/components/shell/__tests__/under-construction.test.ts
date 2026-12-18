import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AuthorizedSidebarNavItem } from "../SidebarNavSection";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  useAccess: () => ({
    snapshot: null,
    isLoading: true,
    error: null,
    signInTenantSlug: null,
    refresh: async () => {},
  }),
}));

import { SidebarNavSection } from "../SidebarNavSection";
import { filterSidebarItems } from "../sidebar-authz";
import {
  UNDER_CONSTRUCTION_BANNER_DESCRIPTION,
  UNDER_CONSTRUCTION_BANNER_TITLE,
  UnderConstructionBanner,
} from "../UnderConstructionBanner";
import { PlatformBuildCoverageView } from "@/features/platform/PlatformBuildCoverageView";
import type { AccessSnapshotDto } from "@/contracts";
import { DataStore } from "@/lib/data-store";
import { DEFAULT_CONTEXT_IDS } from "@/lib/routes";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildWorkspaceContext, getSidebarConfig } from "@/lib/workspace-config";

const noop = () => {};

describe("under-construction sidebar badge and page banner", () => {
  describe("happy paths", () => {
    it("renders the Under construction badge on mock-only sidebar items and omits it on Live items", () => {
      const mockOnlyItem: AuthorizedSidebarNavItem = {
        label: "Archive",
        href: "/platform/archive",
        icon: "archive",
        active: false,
        underConstruction: true,
      };
      const liveItem: AuthorizedSidebarNavItem = {
        label: "All Tenants",
        href: "/platform/tenants",
        icon: "tenants",
        active: false,
        underConstruction: false,
      };

      const mockHtml = renderToStaticMarkup(
        React.createElement(SidebarNavSection, {
          items: [mockOnlyItem],
          isCollapsedRail: false,
          onCloseMobile: noop,
          onShowTooltip: noop,
          onClearTooltip: noop,
        })
      );
      expect(mockHtml).toContain("Archive");
      expect(mockHtml).toContain("Under construction");

      const liveHtml = renderToStaticMarkup(
        React.createElement(SidebarNavSection, {
          items: [liveItem],
          isCollapsedRail: false,
          onCloseMobile: noop,
          onShowTooltip: noop,
          onClearTooltip: noop,
        })
      );
      expect(liveHtml).toContain("All Tenants");
      expect(liveHtml).not.toContain("Under construction");
    });

    it("renders the warning banner on mock-only pages and nothing on Live pages", () => {
      const mockBannerHtml = renderToStaticMarkup(
        React.createElement(UnderConstructionBanner, {
          workspace: "platform",
          view: "archive",
        })
      );
      expect(mockBannerHtml).toContain(UNDER_CONSTRUCTION_BANNER_TITLE);
      expect(mockBannerHtml).toContain(UNDER_CONSTRUCTION_BANNER_DESCRIPTION);
      expect(mockBannerHtml).toContain("qrew-ui-alert--warning");

      const liveTenantsHtml = renderToStaticMarkup(
        React.createElement(UnderConstructionBanner, {
          workspace: "platform",
          view: "tenants",
        })
      );
      expect(liveTenantsHtml).toBe("");

      const liveCoverageHtml = renderToStaticMarkup(
        React.createElement(UnderConstructionBanner, {
          workspace: "platform",
          view: "coverage",
        })
      );
      expect(liveCoverageHtml).toBe("");
    });
  });

  describe("edge cases", () => {
    it("renders no banner on profile, landing, or docs routes", () => {
      expect(
        renderToStaticMarkup(
          React.createElement(UnderConstructionBanner, {
            workspace: "platform",
            view: "profile",
            isProfile: true,
          })
        )
      ).toBe("");
      expect(
        renderToStaticMarkup(
          React.createElement(UnderConstructionBanner, {
            workspace: "landing",
            view: "overview",
          })
        )
      ).toBe("");
      expect(
        renderToStaticMarkup(
          React.createElement(UnderConstructionBanner, {
            workspace: "docs",
            view: "api-contracts",
          })
        )
      ).toBe("");
      expect(
        renderToStaticMarkup(
          React.createElement(UnderConstructionBanner, {
            workspace: "docs",
            view: "ui-components/design-system",
          })
        )
      ).toBe("");
    });

    it("renders PlatformBuildCoverageView even when the access snapshot is still loading", () => {
      const html = renderToStaticMarkup(React.createElement(PlatformBuildCoverageView));
      expect(html).toContain("Build coverage");
      expect(html).toContain("Refreshing permissions");
      expect(html).toContain("/platform/coverage");
      expect(html).toContain("Under construction");
      expect(html).toContain("Live");
    });
  });

  describe("error cases", () => {
    it("treats unknown or unlisted views as under construction rather than Live", () => {
      const unknownHtml = renderToStaticMarkup(
        React.createElement(UnderConstructionBanner, {
          workspace: "office",
          view: "nonexistent-future-view",
        })
      );
      expect(unknownHtml).toContain(UNDER_CONSTRUCTION_BANNER_TITLE);
    });

    it("hides the Build coverage sidebar item when platform permission is missing", () => {
      const store = new DataStore();
      const ctx = buildWorkspaceContext(store, "platform", "coverage", {
        tenantId: DEFAULT_CONTEXT_IDS.tenantId,
        officeId: DEFAULT_CONTEXT_IDS.officeId,
      });
      const sidebar = getSidebarConfig(ctx);

      const baseSnapshot: AccessSnapshotDto = {
        catalogVersion: "1.0.0",
        subject: { userId: SEED_IDS.user.sakib, email: "sakib@qrew.io", name: "Sakib" },
        grants: [{ scope: { type: "platform" }, permissions: ["office.ecommerce.product.read"] }],
        entitlements: [],
        issuedAt: "2026-12-10T00:00:00.000Z",
        expiresAt: "2099-01-01T00:00:00.000Z",
      };
      expect(
        filterSidebarItems(sidebar.items, baseSnapshot, ctx).some((i) =>
          i.href.endsWith("/platform/coverage")
        )
      ).toBe(false);

      const authorizedSnapshot: AccessSnapshotDto = {
        ...baseSnapshot,
        grants: [{ scope: { type: "platform" }, permissions: ["platform:status:read"] }],
      };
      expect(
        filterSidebarItems(sidebar.items, authorizedSnapshot, ctx).some((i) =>
          i.href.endsWith("/platform/coverage")
        )
      ).toBe(true);
    });
  });
});
