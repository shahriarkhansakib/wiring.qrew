import { describe, expect, it } from "vitest";
import { buildPermissionCatalog, type PermissionCatalog } from "@/api";
import { ApiError } from "@/api";
import {
  countGrantedPermissions,
  extractOfficeCatalogCategories,
  filterOfficeCatalogCategories,
  mapOfficeRoleApiError,
} from "../office-roles-helpers";

const SAMPLE_CATALOG: PermissionCatalog = buildPermissionCatalog([
  { id: "019a0000-0000-7000-8000-000000000001", catalogCode: "PER_000001", key: "office.ops.file.read", scopeType: "office", moduleKey: "Files", description: "View operational files", isActive: true },
  { id: "019a0000-0000-7000-8000-000000000002", catalogCode: "PER_000002", key: "office.ops.file.archive", scopeType: "office", moduleKey: "Files", description: "Archive operational files", isActive: true },
  { id: "019a0000-0000-7000-8000-000000000003", catalogCode: "PER_000003", key: "shared.audit.event.read", scopeType: "shared", moduleKey: "Audit", description: "Read audit events", isActive: true },
  { id: "019a0000-0000-7000-8000-000000000004", catalogCode: "PER_000004", key: "tenant:read", scopeType: "tenant", moduleKey: "Tenancy", description: "View tenant summary", isActive: true },
]);

describe("Office Roles helpers", () => {
  describe("happy paths", () => {
    it("extracts categories and filters by search query", () => {
      const categories = extractOfficeCatalogCategories(SAMPLE_CATALOG);
      expect(categories.map(([name]) => name)).toEqual(["Files", "Audit"]);

      const filtered = filterOfficeCatalogCategories(categories, "archive");
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.visible.map((p) => p.key)).toEqual(["office.ops.file.archive"]);
      expect(countGrantedPermissions(categories[0]![1], new Set(["office.ops.file.read"]))).toBe(1);
    });
  });

  describe("edge cases", () => {
    it("returns empty categories when catalog is undefined or search has no match", () => {
      expect(extractOfficeCatalogCategories(undefined)).toEqual([]);
      const categories = extractOfficeCatalogCategories(SAMPLE_CATALOG);
      expect(filterOfficeCatalogCategories(categories, "nonexistent")).toEqual([]);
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
