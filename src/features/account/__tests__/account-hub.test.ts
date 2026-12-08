import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { AccountTenantItemDto, AuditLogDto } from "@/contracts";
import {
  computeAccountSummary,
  extractAccountApiErrors,
  filterAccountTenants,
  formatAuditLogDescription,
  formatIsoDateShort,
  formatIsoDateTimeShort,
  isUnauthorizedError,
  resolveMockLocal2FA,
} from "../account-helpers";

const SAMPLE_TENANTS: AccountTenantItemDto[] = [
  {
    id: "0190a7f2-0000-7000-8000-000000000001",
    name: "Meridian Group",
    slug: "meridian-group",
    status: "active",
    createdAt: "2026-10-05T00:00:00.000Z",
    roleKey: "tenant_owner",
    membershipStatus: "active",
    plan: "Enterprise",
    officeCount: 2,
    memberCount: 5,
  },
  {
    id: "0190a7f2-0000-7000-8000-000000000002",
    name: "মেঘনা লজিস্টিক্স",
    slug: "meghna-logistics",
    status: "suspended",
    createdAt: "2026-10-06T00:00:00.000Z",
    roleKey: "tenant_owner",
    membershipStatus: "active",
    plan: "Professional",
    officeCount: 0,
    memberCount: 1,
  },
];

const SAMPLE_LOG: AuditLogDto = {
  id: "0190a7f2-0000-7000-8000-000000000010",
  actorUserId: null,
  actorEmail: null,
  actorName: "Rafiqul Islam",
  tenantId: "0190a7f2-0000-7000-8000-000000000001",
  officeId: null,
  scopeType: "tenant",
  action: "CREATE",
  targetType: "Tenant",
  targetId: "0190a7f2-0000-7000-8000-000000000001",
  metadata: { description: "Provisioned organization Meridian Group" },
  createdAt: "2026-10-05T14:30:00.000Z",
};

describe("Account Hub helpers", () => {
  describe("happy paths", () => {
    it("computes total and active sub-platform counts", () => {
      expect(computeAccountSummary(SAMPLE_TENANTS)).toEqual({
        totalCount: 2,
        activeCount: 1,
      });
    });

    it("filters organizations by name, slug, and status", () => {
      expect(filterAccountTenants(SAMPLE_TENANTS, "meridian")).toHaveLength(1);
      expect(filterAccountTenants(SAMPLE_TENANTS, "meghna-logistics")).toHaveLength(1);
      expect(filterAccountTenants(SAMPLE_TENANTS, "suspended")).toHaveLength(1);
    });

    it("formats audit log descriptions and ISO date strings", () => {
      expect(formatAuditLogDescription(SAMPLE_LOG)).toBe(
        "Provisioned organization Meridian Group",
      );
      expect(formatIsoDateShort("2026-10-05T14:30:00.000Z")).toBe("2026-10-05");
      expect(formatIsoDateTimeShort("2026-10-05T14:30:00.000Z")).toBe("2026-10-05 14:30");
    });

    it("maps 422 field errors without a redundant form banner", () => {
      const err = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid tenant payload",
        details: [
          { field: "name", message: "Too short" },
          { field: "slug", message: "Invalid slug" },
        ],
      });
      expect(extractAccountApiErrors(err)).toEqual({
        fieldErrors: { name: "Too short", slug: "Invalid slug" },
        formError: null,
      });
    });
  });

  describe("edge cases", () => {
    it("returns all items on blank search, handles Bangla text, and empty list", () => {
      expect(filterAccountTenants(SAMPLE_TENANTS, "   ")).toHaveLength(2);
      expect(filterAccountTenants(SAMPLE_TENANTS, "মেঘনা")).toHaveLength(1);
      expect(filterAccountTenants([], "meridian")).toEqual([]);
      expect(computeAccountSummary([])).toEqual({ totalCount: 0, activeCount: 0 });
    });

    it("falls back to action/target when audit metadata.description is missing or blank", () => {
      expect(
        formatAuditLogDescription({
          ...SAMPLE_LOG,
          metadata: { description: "   " },
        }),
      ).toBe("CREATE Tenant (0190a7f2-0000-7000-8000-000000000001)");
      expect(formatAuditLogDescription({ ...SAMPLE_LOG, metadata: {} })).toBe(
        "CREATE Tenant (0190a7f2-0000-7000-8000-000000000001)",
      );
    });

    it("handles empty dates and SSR local 2FA lookup safely", () => {
      expect(formatIsoDateShort("")).toBe("—");
      expect(formatIsoDateTimeShort("")).toBe("—");
      expect(resolveMockLocal2FA("rafiqul.islam@meridian.com")).toBe(false);
    });
  });

  describe("error cases", () => {
    it("exposes form-level alert + slug highlight on 409 conflict", () => {
      const err = new ApiError({
        status: 409,
        code: "TENANT_SLUG_TAKEN",
        message: 'A sub-platform with slug "/t/sst" already exists.',
        details: [{ field: "slug", message: 'Slug "sst" is already taken' }],
      });
      expect(extractAccountApiErrors(err)).toEqual({
        fieldErrors: { slug: 'Slug "sst" is already taken' },
        formError: 'A sub-platform with slug "/t/sst" already exists.',
      });
    });

    it("detects 401 unauthorized vs 403/500 and generic Error values", () => {
      const err401 = new ApiError({ status: 401, code: "UNAUTHORIZED", message: "Sign in" });
      const err403 = new ApiError({ status: 403, code: "FORBIDDEN", message: "Forbidden" });
      expect(isUnauthorizedError(err401)).toBe(true);
      expect(isUnauthorizedError(err403)).toBe(false);
      expect(isUnauthorizedError(new Error("boom"))).toBe(false);
      expect(extractAccountApiErrors(new Error("boom"))).toEqual({
        fieldErrors: {},
        formError: "boom",
      });
      expect(extractAccountApiErrors(null)).toEqual({ fieldErrors: {}, formError: null });
    });
  });
});
