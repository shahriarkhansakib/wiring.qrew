import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import {
  extractFieldErrors,
  formatIsoDate,
  formatLifecycleLabel,
} from "../tenant-workspace-utils";

describe("tenant-workspace-utils", () => {
  describe("happy paths", () => {
    it("formats lifecycle status labels and ISO dates", () => {
      expect(formatLifecycleLabel("active")).toBe("Active");
      expect(formatLifecycleLabel("SUSPENDED")).toBe("Suspended");
      expect(formatIsoDate("2026-09-12T00:00:00.000Z")).toBe("2026-09-12");
    });
  });

  describe("edge cases", () => {
    it("handles empty status and short date strings gracefully", () => {
      expect(formatLifecycleLabel("")).toBe("Active");
      expect(formatIsoDate("")).toBe("");
      expect(formatIsoDate("2026-09")).toBe("2026-09");
    });
  });

  describe("error cases", () => {
    it("maps ApiError details to allowed fields and falls back to formError", () => {
      const fieldApiError = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [
          { field: "email", message: "Enter a valid email" },
          { field: "email", message: "Duplicate detail ignored" },
          { field: "unknown", message: "Ignored field" },
        ],
      });
      expect(extractFieldErrors(fieldApiError, ["email", "name"], "Fallback")).toEqual({
        fieldErrors: { email: "Enter a valid email" },
        formError: null,
      });

      const conflictApiError = new ApiError({
        status: 409,
        code: "MEMBER_ALREADY_EXISTS",
        message: "Already a member",
        details: [],
      });
      expect(extractFieldErrors(conflictApiError, ["email"], "Fallback")).toEqual({
        fieldErrors: {},
        formError: "Already a member",
      });

      expect(extractFieldErrors(new Error("Network down"), ["email"], "Fallback")).toEqual({
        fieldErrors: {},
        formError: "Network down",
      });
      expect(extractFieldErrors("unexpected", ["email"], "Fallback")).toEqual({
        fieldErrors: {},
        formError: "Fallback",
      });
    });
  });
});
