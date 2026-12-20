import { describe, expect, it } from "vitest";
import { ApiError, buildPermissionCatalog, type PermissionCatalog } from "@/api";
import {
  countGrantedPermissions,
  extractOfficeCatalogCategories,
  filterOfficeCatalogCategories,
  getOfficeAdminRoleSwitchState,
  isSensitivePermissionKey,
  mapOfficeRoleApiError,
  slugifyOfficeRoleKey,
} from "../office-roles-helpers";

const SAMPLE_CATALOG: PermissionCatalog = buildPermissionCatalog([
  {
    id: "019a0000-0000-7000-8000-000000000001",
    catalogCode: "PER_000001",
    key: "office.ops.file.read",
    scopeType: "office",
    moduleKey: "Files",
    description: "View operational files",
    isActive: true,
  },
  {
    id: "019a0000-0000-7000-8000-000000000002",
    catalogCode: "PER_000002",
    key: "office.role.delete",
    scopeType: "office",
    moduleKey: "Roles",
    description: "Delete office role",
    isActive: true,
  },
  {
    id: "019a0000-0000-7000-8000-000000000003",
    catalogCode: "PER_000003",
    key: "shared.audit.event.read",
    scopeType: "shared",
    moduleKey: "Audit",
    description: "Read audit events",
    isActive: true,
  },
  {
    id: "019a0000-0000-7000-8000-000000000004",
    catalogCode: "PER_000004",
    key: "tenant:read",
    scopeType: "tenant",
    moduleKey: "Tenancy",
    description: "View tenant summary",
    isActive: true,
  },
]);

describe("Office Roles helpers", () => {
  describe("happy paths", () => {
    it("extracts categories, filters by search query, and marks sensitive keys", () => {
      const categories = extractOfficeCatalogCategories(SAMPLE_CATALOG);
      expect(categories.map(([name]) => name)).toEqual(["Files", "Roles", "Audit"]);

      const filtered = filterOfficeCatalogCategories(categories, "delete");
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.visible.map((p) => p.key)).toEqual(["office.role.delete"]);
      expect(countGrantedPermissions(categories[0]![1], new Set(["office.ops.file.read"]))).toBe(1);

      expect(isSensitivePermissionKey("office.role.delete")).toBe(true);
      expect(isSensitivePermissionKey("office.finance.requisition.disburse")).toBe(true);
      expect(isSensitivePermissionKey("office.ops.file.read")).toBe(false);
      expect(slugifyOfficeRoleKey("Order Packer #1")).toBe("order-packer-1");
    });

    it("computes Office Admin delegation switch state when enabled or off", () => {
      expect(
        getOfficeAdminRoleSwitchState({
          enabled: false,
          canUpdate: true,
          isLoading: false,
          isUpdating: false,
        })
      ).toEqual({ checked: false, disabled: false, badgeLabel: "Off" });

      expect(
        getOfficeAdminRoleSwitchState({
          enabled: true,
          canUpdate: true,
          isLoading: false,
          isUpdating: false,
        })
      ).toEqual({ checked: true, disabled: false, badgeLabel: "Enabled" });
    });
  });

  describe("edge cases", () => {
    it("disables the delegation switch while loading, updating, or when undefined", () => {
      expect(
        getOfficeAdminRoleSwitchState({
          enabled: undefined,
          canUpdate: true,
          isLoading: true,
          isUpdating: false,
        })
      ).toEqual({ checked: false, disabled: true, badgeLabel: "Off" });

      expect(
        getOfficeAdminRoleSwitchState({
          enabled: true,
          canUpdate: true,
          isLoading: false,
          isUpdating: true,
        })
      ).toEqual({ checked: true, disabled: true, badgeLabel: "Enabled" });
    });
    it("returns empty categories when catalog is undefined or search has no match", () => {
      expect(extractOfficeCatalogCategories(undefined)).toEqual([]);
      const categories = extractOfficeCatalogCategories(SAMPLE_CATALOG);
      expect(filterOfficeCatalogCategories(categories, "nonexistent")).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("maps 422 field errors including permissions and unmapped ApiError messages cleanly", () => {
      const fieldErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [
          { field: "name", message: "Duplicate role name" },
          { field: "permissions", message: "Unknown permission key: foo.bar" },
        ],
      });
      expect(mapOfficeRoleApiError(fieldErr, "Fallback")).toEqual({
        formError: null,
        fieldErrors: {
          name: "Duplicate role name",
          permissions: "Unknown permission key: foo.bar",
        },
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

    it("disables the delegation switch when actor lacks office.settings.update", () => {
      expect(
        getOfficeAdminRoleSwitchState({
          enabled: false,
          canUpdate: false,
          isLoading: false,
          isUpdating: false,
        })
      ).toEqual({ checked: false, disabled: true, badgeLabel: "Off" });
    });
  });
});
