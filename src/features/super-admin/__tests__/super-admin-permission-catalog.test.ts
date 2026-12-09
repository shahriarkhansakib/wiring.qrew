import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError, queryKeys } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { PermissionCatalogDto, PermissionCatalogItemDto } from "@/contracts";
import { SuperAdminPermissionCatalogView } from "../SuperAdminPermissionCatalogView";
import {
  buildScopeTabItems,
  countDestructiveSelected,
  countSelectedInPermissions,
  filterScopeCategories,
  getScopePermissions,
} from "../permission-catalog-helpers";

const SAMPLE_ITEMS: PermissionCatalogItemDto[] = [
  {
    key: "platform:tenants:read",
    resource: "tenants",
    action: "read",
    scopeLevel: "platform",
    category: "Tenants Management",
    title: "View Tenant Directory",
    scope: "Platform Directory",
    type: "read",
    description: "Access root-level tenant directory.",
    sensitive: false,
    planFeature: null,
    legacyKeys: ["tenant:view"],
  },
  {
    key: "platform:tenants:read_sensitive",
    resource: "tenants",
    action: "read_sensitive",
    scopeLevel: "platform",
    category: "Tenants Management",
    title: "View Sensitive Tenant Data",
    scope: "Security Audit",
    type: "read",
    description: "Inspect root API tokens and contract terms.",
    sensitive: true,
    planFeature: null,
    legacyKeys: ["tenant:view_sensitive"],
  },
  {
    key: "platform:tenants:delete",
    resource: "tenants",
    action: "delete",
    scopeLevel: "platform",
    category: "Tenants Management",
    title: "Destroy Tenant Organization",
    scope: "Irreversible Cascade",
    type: "danger",
    description: "Permanently purge organization tenant instance.",
    sensitive: false,
    planFeature: null,
    legacyKeys: ["tenant:delete"],
  },
];

const SAMPLE_OFFICE_ITEM: PermissionCatalogItemDto = {
  key: "office:invoices:author_formulas",
  resource: "invoices",
  action: "author_formulas",
  scopeLevel: "office",
  category: "Invoicing & Billing",
  title: "Author Custom Formulas",
  scope: "Formula Builder",
  type: "write",
  description: "Write custom invoice formulas and edit constants.",
  sensitive: false,
  planFeature: "Advanced Dynamic Formula Invoicing",
  legacyKeys: ["invoice:author_formulas"],
};

const SAMPLE_CATALOG: PermissionCatalogDto = {
  catalogVersion: "1.0.0",
  updatedAt: "2026-12-09T00:00:00.000Z",
  scopes: [
    {
      id: "platform",
      name: "Platform Permissions",
      scopeLabel: "Platform Scope",
      description: "Root-level platform governance — Super Admin only",
      categories: [
        {
          name: "Tenants Management",
          slug: "tenants-management",
          permissions: SAMPLE_ITEMS,
        },
      ],
    },
    {
      id: "office",
      name: "Office Permissions",
      scopeLabel: "Office Scope",
      description: "Local branch operational permissions",
      categories: [
        {
          name: "Invoicing & Billing",
          slug: "invoicing-billing",
          permissions: [SAMPLE_OFFICE_ITEM],
        },
      ],
    },
  ],
};

async function renderCatalogView(options?: {
  data?: PermissionCatalogDto;
  error?: ApiError;
}): Promise<string> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: false, retryOnMount: false },
    },
  });
  const key = queryKeys.permissionCatalog.list({});
  if (options?.data !== undefined) {
    client.setQueryData(key, options.data);
  } else if (options?.error) {
    await client
      .fetchQuery({
        queryKey: key,
        queryFn: () => Promise.reject(options.error),
        retry: false,
      })
      .catch(() => {});
  }

  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        UiFeedbackProvider,
        null,
        React.createElement(SuperAdminPermissionCatalogView)
      )
    )
  );
}

describe("SuperAdminPermissionCatalogView", () => {
  describe("happy paths", () => {
    it("filters categories by access type and search query and builds tab badges", () => {
      const categories = SAMPLE_CATALOG.scopes[0]!.categories;
      const dangerOnly = filterScopeCategories(categories, "", new Set(["danger"]));
      expect(dangerOnly).toHaveLength(1);
      expect(dangerOnly[0]!.visiblePerms.map((p) => p.key)).toEqual(["platform:tenants:delete"]);

      const byLegacySearch = filterScopeCategories(categories, "tenant:view_sensitive", new Set());
      expect(byLegacySearch[0]!.visiblePerms.map((p) => p.key)).toEqual([
        "platform:tenants:read_sensitive",
      ]);

      const selected = new Set(["platform:tenants:read", "platform:tenants:delete"]);
      expect(countSelectedInPermissions(getScopePermissions(SAMPLE_CATALOG.scopes[0]), selected)).toBe(2);
      expect(countDestructiveSelected(SAMPLE_CATALOG.scopes, selected)).toBe(1);

      const tabs = buildScopeTabItems(SAMPLE_CATALOG.scopes, selected);
      expect(tabs[0]).toMatchObject({ id: "platform", label: "Platform", badge: "3 · 2 selected" });
      expect(tabs[1]).toMatchObject({ id: "office", label: "Office", badge: 1 });
    });

    it("renders populated catalog tabs, version badge, categories, and permission cards", async () => {
      const html = await renderCatalogView({ data: SAMPLE_CATALOG });
      expect(html).toContain("Permission Catalog");
      expect(html).toContain("v1.0.0");
      expect(html).toContain("Tenants Management");
      expect(html).toContain("platform:tenants:read");
      expect(html).toContain("Sensitive");
      expect(html).toContain("0 of 3 enabled");
    });
  });

  describe("edge cases", () => {
    it("handles empty catalogs, missing scopes, and Bangla/Unicode search filters", async () => {
      expect(getScopePermissions(undefined)).toEqual([]);
      expect(
        filterScopeCategories(SAMPLE_CATALOG.scopes[0]!.categories, "বাংলা", new Set())
      ).toEqual([]);

      const emptyHtml = await renderCatalogView({
        data: {
          catalogVersion: "1.0.0",
          updatedAt: "2026-12-09T00:00:00.000Z",
          scopes: [],
        },
      });
      expect(emptyHtml).toContain("No permissions in the catalog");
    });
  });

  describe("error cases", () => {
    it("renders loading skeleton before catalog resolves", async () => {
      const loadingHtml = await renderCatalogView();
      expect(loadingHtml).toContain('aria-busy="true"');
    });

    it("renders warning without retry for 403 and danger alert with retry for 422/404/409/500", async () => {
      const forbiddenHtml = await renderCatalogView({
        error: new ApiError({
          status: 403,
          code: "FORBIDDEN",
          message: "Forbidden",
        }),
      });
      expect(forbiddenHtml).toContain("You don&#x27;t have access to the permission catalog");
      expect(forbiddenHtml).not.toContain("Retry");

      for (const [status, code] of [
        [422, "VALIDATION_ERROR"],
        [404, "NOT_FOUND"],
        [409, "CONFLICT"],
        [500, "INTERNAL_ERROR"],
      ] as const) {
        const errorHtml = await renderCatalogView({
          error: new ApiError({
            status,
            code,
            message: `Error ${status}`,
          }),
        });
        expect(errorHtml).toContain("Couldn&#x27;t load permission catalog");
        expect(errorHtml).toContain(`Error ${status}`);
        expect(errorHtml).toContain("Retry");
      }
    });
  });
});
