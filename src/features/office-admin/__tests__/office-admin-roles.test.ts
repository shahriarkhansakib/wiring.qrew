import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import { mapOfficeAdminRoleError, slugifyAdminRoleKey } from "../office-admin-roles-helpers";

describe("Office Admin Roles view helpers", () => {
  describe("happy paths", () => {
    it("builds a role key from its name", () => {
      expect(slugifyAdminRoleKey("Gate Clerk")).toBe("gate-clerk");
    });
  });

  describe("edge cases", () => {
    it("puts a 422 detail on its field instead of the form", () => {
      const error = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [{ field: "name", message: "Duplicate name" }],
      });
      expect(mapOfficeAdminRoleError(error, "Fallback")).toEqual({
        formError: null,
        fieldErrors: { name: "Duplicate name" },
      });
    });
  });

  describe("error cases", () => {
    it("shows the server message at form level when no field is named", () => {
      const error = new ApiError({ status: 403, code: "FORBIDDEN", message: "Not allowed." });
      expect(mapOfficeAdminRoleError(error, "Fallback")).toEqual({
        formError: "Not allowed.",
        fieldErrors: {},
      });
    });
  });
});
