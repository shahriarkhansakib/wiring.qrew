import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import {
  getOfficeAdminRolesMode,
  isRoleManagementDisabledError,
  mapOfficeAdminRoleError,
} from "../office-admin-roles-helpers";

describe("Office Admin Roles view helpers", () => {
  describe("happy paths", () => {
    it("keeps view read-only when switch is off even if actor has role permissions", () => {
      expect(
        getOfficeAdminRolesMode({
          officeAdminRoleManagement: false,
          canCreate: true,
          canUpdate: true,
          canGrantPermissions: true,
          canDelete: true,
        })
      ).toEqual({
        isDelegated: false,
        canCreate: false,
        canUpdate: false,
        canGrantPermissions: false,
        canDelete: false,
        isReadOnly: true,
      });
    });

    it("enables create, edit, grant, and delete when switch is on and actor has permissions", () => {
      expect(
        getOfficeAdminRolesMode({
          officeAdminRoleManagement: true,
          canCreate: true,
          canUpdate: true,
          canGrantPermissions: true,
          canDelete: true,
        })
      ).toEqual({
        isDelegated: true,
        canCreate: true,
        canUpdate: true,
        canGrantPermissions: true,
        canDelete: true,
        isReadOnly: false,
      });
    });
  });

  describe("edge cases", () => {
    it("keeps permissions read-only when switch is on but actor lacks grant_permission", () => {
      const mode = getOfficeAdminRolesMode({
        officeAdminRoleManagement: true,
        canCreate: true,
        canUpdate: true,
        canGrantPermissions: false,
        canDelete: false,
      });
      expect(mode.canCreate).toBe(true);
      expect(mode.isReadOnly).toBe(true);
    });
  });

  describe("error cases", () => {
    it("flags 403 ROLE_MANAGEMENT_DISABLED for inline alert display", () => {
      const disabledErr = new ApiError({
        status: 403,
        code: "ROLE_MANAGEMENT_DISABLED",
        message: "Office Admin role management is disabled for this office.",
      });
      expect(isRoleManagementDisabledError(disabledErr)).toBe(true);
      expect(mapOfficeAdminRoleError(disabledErr, "Fallback")).toEqual({
        isDisabledError: true,
        formError: "Office Admin role management is disabled for this office.",
        fieldErrors: {},
      });

      const genericErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [{ field: "name", message: "Duplicate name" }],
      });
      expect(isRoleManagementDisabledError(genericErr)).toBe(false);
      expect(mapOfficeAdminRoleError(genericErr, "Fallback")).toEqual({
        isDisabledError: false,
        formError: null,
        fieldErrors: { name: "Duplicate name" },
      });
    });
  });
});
