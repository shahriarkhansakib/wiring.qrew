import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { AccessSnapshotDto, PermissionCatalogItemDto, RoleDto } from "@/contracts";
import { can } from "@/lib/access";
import {
  draftFromRole,
  groupPermissionsByCategory,
  isEligiblePermission,
  isSensitivePermissionKey,
  sameSet,
  slugifyRoleKey,
} from "../role-studio-utils";
import { mapTenantRoleMutationError } from "../useTenantRolesStudio";

const SAMPLE_CATALOG: PermissionCatalogItemDto[] = [
  {
    id: "019a0000-0000-7000-8000-000000000001",
    catalogCode: "PER_000001",
    key: "tenant:read",
    scopeType: "tenant",
    moduleKey: "Tenant",
    description: "View tenant summary",
    isActive: true,
  },
  {
    id: "019a0000-0000-7000-8000-000000000002",
    catalogCode: "PER_000002",
    key: "tenant.owner.transfer",
    scopeType: "tenant",
    moduleKey: "Tenant",
    description: "Transfer tenant ownership",
    isActive: true,
  },
  {
    id: "019a0000-0000-7000-8000-000000000003",
    catalogCode: "PER_000003",
    key: "office.ops.file.read",
    scopeType: "office",
    moduleKey: "Files",
    description: "View office files",
    isActive: true,
  },
  {
    id: "019a0000-0000-7000-8000-000000000004",
    catalogCode: "PER_000004",
    key: "platform:tenants:manage",
    scopeType: "platform",
    moduleKey: "Platform",
    description: "Platform-only tenant management",
    isActive: true,
  },
];

describe("Tenant Roles & Settings helpers", () => {
  describe("happy paths", () => {
    it("slugifies role keys and builds drafts from canonical RoleDto", () => {
      expect(slugifyRoleKey("  Operations Lead!  ")).toBe("operations-lead");

      const role: RoleDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-000000000001",
        tenantId: "0195a1b2-3c4d-7e8f-9a0b-000000000002",
        officeId: null,
        scopeType: "tenant",
        key: "ops-lead",
        name: "Operations Lead",
        isSystem: false,
        permissions: ["tenant:read"],
        createdAt: "2026-01-01T00:00:00.000Z",
      };
      const draft = draftFromRole(role);
      expect(draft.permissions).toEqual(["tenant:read"]);
    });

    it("groups eligible permissions by category, filters selected-only, and flags sensitive keys", () => {
      const selected = new Set(["office.ops.file.read"]);
      const groups = groupPermissionsByCategory(SAMPLE_CATALOG, "office", "", true, selected);

      expect(groups).toHaveLength(1);
      expect(groups[0]?.category).toBe("Files");
      expect(groups[0]?.items.map((p) => p.key)).toEqual(["office.ops.file.read"]);

      expect(isSensitivePermissionKey("tenant.role.delete")).toBe(true);
      expect(isSensitivePermissionKey("tenant.role.grant_permission")).toBe(true);
      expect(isSensitivePermissionKey("tenant:read")).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("keeps each role to its own side and never offers owner-only permissions", () => {
      expect(isEligiblePermission(SAMPLE_CATALOG[1]!, "tenant")).toBe(false);
      expect(isEligiblePermission(SAMPLE_CATALOG[3]!, "tenant")).toBe(false);
      expect(isEligiblePermission(SAMPLE_CATALOG[0]!, "office")).toBe(false);
      expect(isEligiblePermission(SAMPLE_CATALOG[2]!, "office")).toBe(true);
      expect(isEligiblePermission(SAMPLE_CATALOG[2]!, "tenant")).toBe(false);
      expect(
        isEligiblePermission({ ...SAMPLE_CATALOG[2]!, key: "office.owner.manage" }, "office")
      ).toBe(false);
    });

    it("compares permission sets regardless of order", () => {
      expect(sameSet(["a", "b"], ["b", "a"])).toBe(true);
      expect(sameSet(["a"], ["a", "b"])).toBe(false);
    });
  });

  describe("error cases", () => {
    it("maps unknown permission key 422 errors to fieldErrors.permissions", () => {
      const apiErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Unknown permission key: bogus.key",
        details: [{ field: "permissions", message: "Unknown permission key: bogus.key" }],
      });
      expect(mapTenantRoleMutationError(apiErr, "Fallback")).toEqual({
        formError: null,
        fieldErrors: { permissions: "Unknown permission key: bogus.key" },
      });
    });

    it("puts a refused short name on its field, as Qrew sends it: a 409 without details", () => {
      for (const [code, message] of [
        ["ROLE_KEY_EXISTS", /already used/],
        ["RESERVED_ROLE_KEY", /built-in role/],
      ] as const) {
        const error = new ApiError({ status: 409, code, message: "Role key 'packer' ..." });
        const mapped = mapTenantRoleMutationError(error, "Fallback");
        expect(mapped.formError).toBeNull();
        expect(mapped.fieldErrors.key).toMatch(message);
      }
    });

    it("denies tenant.role.create when the access snapshot lacks that permission", () => {
      const tenantId = "0195a1b2-3c4d-7e8f-9a0b-000000000002";
      const snapshot: AccessSnapshotDto = {
        catalogVersion: "1.0.0",
        subject: {
          userId: "0195a1b2-3c4d-7e8f-9a0b-000000000099",
          email: "reader@qrew.demo",
          name: "Role Reader",
        },
        grants: [{ scope: { type: "tenant", tenantId }, permissions: ["tenant.role.read"] }],
        entitlements: [],
        issuedAt: "2026-01-01T00:00:00.000Z",
        expiresAt: "2099-01-01T00:00:00.000Z",
      };
      expect(can(snapshot, "tenant.role.create", { type: "tenant", tenantId }).allowed).toBe(false);
      expect(can(snapshot, "tenant.role.read", { type: "tenant", tenantId }).allowed).toBe(true);
    });

    it("returns no groups when search matches nothing", () => {
      const groups = groupPermissionsByCategory(
        SAMPLE_CATALOG,
        "tenant",
        "nonexistent-query",
        false,
        new Set()
      );
      expect(groups).toEqual([]);
    });
  });
});
