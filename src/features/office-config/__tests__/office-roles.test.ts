import { describe, expect, it } from "vitest";
import type { PermissionCatalogDto } from "@/contracts";
import { ApiError } from "@/api";
import {
  countGrantedPermissions,
  extractOfficeCatalogCategories,
  filterOfficeCatalogCategories,
  mapOfficeRoleApiError,
} from "../office-roles-helpers";

const SAMPLE_CATALOG: PermissionCatalogDto = {
  catalogVersion: "1.0.0",
  updatedAt: "2026-12-09T00:00:00.000Z",
  scopes: [
    {
      id: "office",
      name: "Office",
      scopeLabel: "Office",
      description: "Office permissions",
      categories: [
        {
          name: "Files",
          slug: "files",
          permissions: [
            {
              key: "office:files:read",
              resource: "files",
              action: "read",
              scopeLevel: "office",
              category: "Files",
              title: "View Files",
              scope: "Files",
              type: "read",
              description: "Read office files",
              sensitive: false,
              planFeature: null,
              legacyKeys: ["file:view"],
            },
            {
              key: "office:files:archive",
              resource: "files",
              action: "archive",
              scopeLevel: "office",
              category: "Files",
              title: "Archive Files",
              scope: "Files",
              type: "danger",
              description: "Archive office files",
              sensitive: true,
              planFeature: null,
              legacyKeys: ["file:archive"],
            },
          ],
        },
      ],
    },
  ],
};

describe("Office Roles helpers", () => {
  describe("happy paths", () => {
    it("extracts categories and filters by search query and access type", () => {
      const categories = extractOfficeCatalogCategories(SAMPLE_CATALOG);
      expect(categories).toHaveLength(1);

      const filtered = filterOfficeCatalogCategories(
        categories,
        "archive",
        new Set(["danger"])
      );
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.visible.map((p) => p.key)).toEqual(["office:files:archive"]);
      expect(countGrantedPermissions(categories[0]![1], new Set(["office:files:read"]))).toBe(1);
    });
  });

  describe("edge cases", () => {
    it("returns empty categories when catalog is undefined or search has no match", () => {
      expect(extractOfficeCatalogCategories(undefined)).toEqual([]);
      const categories = extractOfficeCatalogCategories(SAMPLE_CATALOG);
      expect(filterOfficeCatalogCategories(categories, "nonexistent", new Set())).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("maps 422 field errors and unmapped ApiError messages cleanly", () => {
      const fieldErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [{ field: "name", message: "Duplicate role name" }],
      });
      expect(mapOfficeRoleApiError(fieldErr, "Fallback")).toEqual({
        formError: null,
        fieldErrors: { name: "Duplicate role name" },
      });

      const conflictErr = new ApiError({
        status: 409,
        code: "ROLE_IN_USE",
        message: "Role is assigned",
      });
      expect(mapOfficeRoleApiError(conflictErr, "Fallback")).toEqual({
        formError: "Role is assigned",
        fieldErrors: {},
      });
    });
  });
});
