import { describe, expect, it } from "vitest";
import type { PermissionCatalogItemDto, TenantStudioRoleDto } from "@/contracts";
import {
  canonicalizeRolePermissions,
  draftFromRole,
  groupPermissionsByCategory,
  isEligiblePermission,
  sameSet,
  slugifyRoleKey,
} from "../role-studio-utils";

const SAMPLE_CATALOG: PermissionCatalogItemDto[] = [
  {
    key: "tenant:overview:read",
    resource: "overview",
    action: "read",
    scopeLevel: "tenant",
    category: "Tenant",
    title: "View tenant overview",
    scope: "Tenant",
    type: "read",
    description: "View tenant summary",
    sensitive: false,
    planFeature: null,
    legacyKeys: ["tenant:read"],
  },
  {
    key: "tenant:owner:transfer",
    resource: "owner",
    action: "transfer",
    scopeLevel: "tenant",
    category: "Tenant",
    title: "Transfer ownership",
    scope: "Tenant",
    type: "danger",
    description: "Transfer tenant ownership",
    sensitive: true,
    planFeature: null,
    legacyKeys: ["tenant.owner.transfer"],
  },
  {
    key: "office:files:read",
    resource: "files",
    action: "read",
    scopeLevel: "office",
    category: "Files",
    title: "View files",
    scope: "Office",
    type: "read",
    description: "View office files",
    sensitive: false,
    planFeature: null,
    legacyKeys: ["file:view"],
  },
  {
    key: "platform:tenants:manage",
    resource: "tenants",
    action: "manage",
    scopeLevel: "platform",
    category: "Platform",
    title: "Manage tenants",
    scope: "Platform",
    type: "write",
    description: "Platform-only tenant management",
    sensitive: true,
    planFeature: null,
    legacyKeys: [],
  },
];

describe("Tenant Roles & Settings helpers", () => {
  describe("happy paths", () => {
    it("slugifies role keys and canonicalizes legacy permission keys", () => {
      expect(slugifyRoleKey("  Operations Lead!  ")).toBe("operations-lead");

      const canonical = canonicalizeRolePermissions(["tenant:read", "file:view"], SAMPLE_CATALOG);
      expect(canonical).toEqual(["tenant:overview:read", "office:files:read"]);

      const role: TenantStudioRoleDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-000000000001",
        tenantId: "0195a1b2-3c4d-7e8f-9a0b-000000000002",
        officeId: null,
        scopeType: "tenant",
        key: "ops-lead",
        name: "Operations Lead",
        color: "#5865f2",
        isSystem: false,
        permissions: ["tenant:read"],
        createdAt: "2026-01-01T00:00:00.000Z",
      };
      const draft = draftFromRole(role, SAMPLE_CATALOG);
      expect(draft.permissions).toEqual(["tenant:overview:read"]);
    });

    it("groups eligible permissions by category and filters by selected-only", () => {
      const selected = new Set(["office:files:read"]);
      const groups = groupPermissionsByCategory(SAMPLE_CATALOG, "tenant", "", true, selected);

      expect(groups).toHaveLength(1);
      expect(groups[0]?.category).toBe("Files");
      expect(groups[0]?.items.map((p) => p.key)).toEqual(["office:files:read"]);
    });
  });

  describe("edge cases", () => {
    it("excludes platform permissions and tenant.owner.transfer from tenant/office roles", () => {
      expect(isEligiblePermission(SAMPLE_CATALOG[1]!, "tenant")).toBe(false);
      expect(isEligiblePermission(SAMPLE_CATALOG[3]!, "tenant")).toBe(false);
      expect(isEligiblePermission(SAMPLE_CATALOG[0]!, "office")).toBe(false);
      expect(isEligiblePermission(SAMPLE_CATALOG[2]!, "office")).toBe(true);
    });

    it("compares permission sets regardless of order", () => {
      expect(sameSet(["a", "b"], ["b", "a"])).toBe(true);
      expect(sameSet(["a"], ["a", "b"])).toBe(false);
    });
  });

  describe("error cases", () => {
    it("preserves unknown keys cleanly when catalog is empty or key is unmapped", () => {
      expect(canonicalizeRolePermissions(["custom:unknown:perm"], [])).toEqual([
        "custom:unknown:perm",
      ]);
      expect(canonicalizeRolePermissions(["custom:unknown:perm"], SAMPLE_CATALOG)).toEqual([
        "custom:unknown:perm",
      ]);
    });
  });
});
