import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { AuditLogDto, OfficeWithRoleDto, TenantWithRoleDto } from "@/contracts";
import { officeHomePath } from "@/lib/member-landing";
import { routes } from "@/lib/routes";
import {
  asTenantSlug,
  extractAccountApiErrors,
  formatAuditLogDescription,
  formatIsoDateShort,
  formatIsoDateTimeShort,
  groupOfficesByTenant,
  isUnauthorizedError,
  resolveMockLocal2FA,
} from "../account-helpers";

const SAMPLE_TENANTS: TenantWithRoleDto[] = [
  {
    id: "0190a7f2-0000-7000-8000-000000000001",
    name: "Meridian Group",
    slug: "meridian-group",
    status: "active",
    createdAt: "2026-10-05T00:00:00.000Z",
    roleKey: "tenant_owner",
    membershipStatus: "active",
  },
  {
    id: "0190a7f2-0000-7000-8000-000000000002",
    name: "মেঘনা লজিস্টিক্স",
    slug: "meghna-logistics",
    status: "suspended",
    createdAt: "2026-10-06T00:00:00.000Z",
    roleKey: "tenant_owner",
    membershipStatus: "active",
  },
];

function makeOffice(overrides: Partial<OfficeWithRoleDto>): OfficeWithRoleDto {
  return {
    id: "0190a7f2-0000-7000-8000-000000000101",
    tenantId: SAMPLE_TENANTS[0].id,
    name: "Dhaka HQ",
    slug: "dhaka-hq",
    status: "active",
    createdAt: "2026-10-05T00:00:00.000Z",
    tenantName: "Meridian Group",
    tenantSlug: "meridian-group",
    effectiveRoleKey: "office_manager",
    effectiveRoleName: "Office Manager",
    officeRoleKey: "office_manager",
    assignmentId: "0190a7f2-0000-7000-8000-000000000201",
    assignmentStatus: "active",
    customRoles: [],
    permissions: ["office:read"],
    ...overrides,
  };
}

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
    it("groups offices under their owning tenant and falls back to the loaded tenants list when tenantName is blank", () => {
      const offices = [
        makeOffice({
          id: "0190a7f2-0000-7000-8000-000000000101",
          tenantId: SAMPLE_TENANTS[0].id,
          name: "Dhaka HQ",
          slug: "dhaka-hq",
          tenantName: "",
          tenantSlug: "meridian-group",
        }),
        makeOffice({
          id: "0190a7f2-0000-7000-8000-000000000102",
          tenantId: SAMPLE_TENANTS[1].id,
          name: "Chittagong Port",
          slug: "chittagong-port",
          tenantName: "মেঘনা লজিস্টিক্স",
          tenantSlug: "meghna-logistics",
        }),
      ];

      const groups = groupOfficesByTenant(SAMPLE_TENANTS, offices);
      expect(groups).toHaveLength(2);
      expect(groups[0]).toMatchObject({
        tenantId: SAMPLE_TENANTS[0].id,
        tenantName: "Meridian Group",
        tenantSlug: "meridian-group",
      });
      expect(groups[0].offices.map((o) => o.name)).toEqual(["Dhaka HQ"]);
      expect(groups[1]).toMatchObject({
        tenantId: SAMPLE_TENANTS[1].id,
        tenantName: "মেঘনা লজিস্টিক্স",
      });
      expect(groups[1].offices.map((o) => o.name)).toEqual(["Chittagong Port"]);
    });

    it("builds tenant portal and office home navigation paths", () => {
      const office = makeOffice({ slug: "dhaka-hq", tenantSlug: "meridian-group" });
      expect(routes.tenantPortal(asTenantSlug(SAMPLE_TENANTS[0].slug))).toBe("/t/meridian-group");
      expect(officeHomePath(office.tenantSlug, office)).toBe("/t/meridian-group/workspace");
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
    it("preserves a tenant with zero offices and handles single-tenant and long-name cases", () => {
      const longName = "Very Long Enterprise Tenant Organization Name That Should Truncate Cleanly";
      const singleTenant: TenantWithRoleDto[] = [
        { ...SAMPLE_TENANTS[0], name: longName },
        SAMPLE_TENANTS[1],
      ];
      const oneOffice = [
        makeOffice({
          tenantId: SAMPLE_TENANTS[0].id,
          tenantSlug: "meridian-group",
        }),
      ];

      const groups = groupOfficesByTenant(singleTenant, oneOffice);
      expect(groups).toHaveLength(2);
      expect(groups[0].tenantName).toBe(longName);
      expect(groups[0].offices).toHaveLength(1);
      expect(groups[1].tenantName).toBe("মেঘনা লজিস্টিক্স");
      expect(groups[1].offices).toEqual([]);
    });

    it("excludes archived offices and revoked assignments while keeping implicit owner rows", () => {
      const offices = [
        makeOffice({ id: "0190a7f2-0000-7000-8000-000000000101", status: "archived" }),
        makeOffice({ id: "0190a7f2-0000-7000-8000-000000000102", assignmentStatus: "revoked" }),
        makeOffice({ id: "0190a7f2-0000-7000-8000-000000000103", assignmentStatus: null }),
      ];

      const groups = groupOfficesByTenant([SAMPLE_TENANTS[0]], offices);
      expect(groups[0].offices.map((o) => o.id)).toEqual([
        "0190a7f2-0000-7000-8000-000000000103",
      ]);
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

    it("keeps loaded tenant groups intact when one tenant has no loaded offices due to a partial failure", () => {
      const partialOffices = [
        makeOffice({
          id: "0190a7f2-0000-7000-8000-000000000101",
          tenantId: SAMPLE_TENANTS[0].id,
          name: "Dhaka HQ",
        }),
      ];
      const groups = groupOfficesByTenant(SAMPLE_TENANTS, partialOffices);
      expect(groups).toHaveLength(2);
      expect(groups[0].offices).toHaveLength(1);
      expect(groups[1].offices).toEqual([]);
    });
  });
});
