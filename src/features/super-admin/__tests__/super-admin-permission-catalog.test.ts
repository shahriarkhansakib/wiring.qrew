import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError, buildPermissionCatalog, queryKeys } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { PermissionCatalogItemDto } from "@/contracts";
import { SuperAdminPermissionCatalogView } from "../SuperAdminPermissionCatalogView";
import {
  buildScopeTabItems,
  countSelectedInPermissions,
  filterScopeCategories,
  getScopePermissions,
} from "../permission-catalog-helpers";

const SAMPLE_ITEMS: PermissionCatalogItemDto[] = [
  { id: "019a0000-0000-7000-8000-000000000001", catalogCode: "PER_000001", key: "platform:tenants:read", scopeType: "platform", moduleKey: "Platform", description: "Inspect customer tenants.", isActive: true },
  { id: "019a0000-0000-7000-8000-000000000002", catalogCode: "PER_000002", key: "platform.role.read", scopeType: "platform", moduleKey: "Platform", description: "View platform role definitions.", isActive: true },
  { id: "019a0000-0000-7000-8000-000000000003", catalogCode: "PER_000003", key: "platform.role.delete", scopeType: "platform", moduleKey: "Platform", description: "Remove a platform role.", isActive: true },
  { id: "019a0000-0000-7000-8000-000000000004", catalogCode: "PER_000004", key: "office.finance.invoice.read", scopeType: "office", moduleKey: "Invoicing", description: "View an invoice and line items.", isActive: true },
];

const SAMPLE_CATALOG = buildPermissionCatalog(SAMPLE_ITEMS);

async function renderCatalogView(options?: {
  data?: PermissionCatalogItemDto[];
  error?: ApiError;
}): Promise<string> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: false, retryOnMount: false },
    },
  });
  const key = queryKeys.permissionCatalog.all;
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
    it("filters categories by search query and builds tab badges", () => {
      const categories = SAMPLE_CATALOG.scopes[0]!.categories;
      const byDescription = filterScopeCategories(categories, "role definitions");
      expect(byDescription[0]!.visiblePerms.map((p) => p.key)).toEqual(["platform.role.read"]);

      const selected = new Set(["platform:tenants:read", "platform.role.delete"]);
      expect(countSelectedInPermissions(getScopePermissions(SAMPLE_CATALOG.scopes[0]), selected)).toBe(2);

      const tabs = buildScopeTabItems(SAMPLE_CATALOG.scopes, selected);
      expect(tabs[0]).toMatchObject({ id: "platform", label: "Platform", badge: "3 · 2 selected" });
      expect(tabs[1]).toMatchObject({ id: "office", label: "Office", badge: 1 });
    });

    it("renders populated catalog tabs, categories, and permission cards", async () => {
      const html = await renderCatalogView({ data: SAMPLE_ITEMS });
      expect(html).toContain("Permission Catalog");
      expect(html).toContain("Inspect customer tenants.");
      expect(html).toContain("platform:tenants:read");
      expect(html).toContain("0 of 3 enabled");
    });
  });

  describe("edge cases", () => {
    it("handles empty catalogs, missing scopes, and Bangla/Unicode search filters", async () => {
      expect(getScopePermissions(undefined)).toEqual([]);
      expect(filterScopeCategories(SAMPLE_CATALOG.scopes[0]!.categories, "বাংলা")).toEqual([]);

      const emptyHtml = await renderCatalogView({ data: [] });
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
