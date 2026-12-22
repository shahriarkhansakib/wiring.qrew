import { describe, expect, it } from "vitest";
import type { AccessSnapshotDto } from "@/contracts";
import { hasAnyTenantGrant, hasOfficeAccess } from "../access";
import { resolveInterfaceSwitch } from "../interface-switch";
import { openableOffices } from "../member-landing";
import { roleSelectState } from "../role-options";
import { DEFAULT_DATA } from "../seed-data";
import { upgradeBuiltInRoles } from "../store/access/built-in-role-upgrade";
import type { PlatformStateData } from "../types";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";

type Grant = AccessSnapshotDto["grants"][number];

const tenantGrant: Grant = {
  scope: { type: "tenant", tenantId: TENANT_ID },
  permissions: ["tenant.read", "office.read"],
};
const officeGrant: Grant = {
  scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID },
  permissions: ["office.member.read"],
};

function snapshot(...grants: Grant[]): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "4.1.0",
    subject: { userId: "019a0000-0000-7000-8000-000000000009", email: "a@qrew.io", name: "A" },
    grants,
    entitlements: [],
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
  };
}

function office(name: string, assignmentStatus: "active" | "revoked" | null = "active") {
  return {
    id: OFFICE_ID,
    name,
    slug: name.toLowerCase(),
    status: "active" as const,
    assignmentStatus,
    permissions: ["office.member.read"],
  };
}

function switchFor(grants: Grant[], offices: ReturnType<typeof office>[]) {
  return resolveInterfaceSwitch({
    snapshot: snapshot(...grants),
    tenantId: TENANT_ID,
    tenantSlug: "sst",
    offices,
    mode: "mock",
  });
}

describe("tenant and office access are separate", () => {
  describe("happy paths", () => {
    it("offers both sides, each leading to a page the person can open", () => {
      const targets = switchFor([tenantGrant, officeGrant], [office("Port"), office("Depot")]);
      expect(targets?.tenantHref).toBe("/tenant/sst/overview");
      expect(targets?.offices.map((o) => o.href)).toEqual([
        "/office/sst/port/dashboard",
        "/office/sst/depot/dashboard",
      ]);
    });

    it("locks the role select of an owner and offers no owner role to anyone else", () => {
      const roles = [
        { id: "owner", name: "Office Owner", isSystem: true },
        { id: "clerk", name: "Clerk", isSystem: false },
      ];
      expect(roleSelectState(roles, "owner")).toEqual({
        options: [{ value: "owner", label: "Office Owner" }],
        isOwner: true,
      });
      expect(roleSelectState(roles, null).options.map((o) => o.label)).toEqual(["No role", "Clerk"]);
    });
  });

  describe("edge cases", () => {
    it("shows no switch to someone with only one side", () => {
      expect(switchFor([officeGrant], [office("Port")])).toBeNull();
      expect(switchFor([tenantGrant], [office("Port", null)])).toBeNull();
      expect(switchFor([tenantGrant], [])).toBeNull();
    });

    it("opens only the offices the person is assigned to", () => {
      const rows = [office("Mine"), office("Listed", null), office("Ended", "revoked")];
      expect(openableOffices(rows).map((o) => o.name)).toEqual(["Mine"]);
    });

    it("upgrades demo data saved with the removed built-in roles", () => {
      const saved = structuredClone(DEFAULT_DATA) as PlatformStateData;
      saved.tenantMembers[0].tenantRole = "Tenant Admin";
      saved.officeStaff[0].officeRole = "Office Manager";
      const upgraded = upgradeBuiltInRoles(saved);
      expect(upgraded.tenantMembers[0].tenantRole).toBe("Tenant Owner");
      expect(upgraded.officeStaff[0].officeRole).toBe("Office Owner");
    });

    it("keeps what a former built-in role could do when it becomes custom, however often it runs", () => {
      const saved = structuredClone(DEFAULT_DATA) as PlatformStateData;
      for (const role of saved.roles.office) {
        if (role.key !== "office_supervisor") continue;
        role.isSystem = true;
        role.permissions = ["office.client.read"];
      }
      saved.roles.office[0].key = "office_manager";
      const upgraded = upgradeBuiltInRoles(upgradeBuiltInRoles(saved));
      const supervisor = upgraded.roles.office.find((r) => r.key === "office_supervisor");
      expect(supervisor?.isSystem).toBe(false);
      expect(supervisor?.permissions).toContain("office.commerce.order.read");
      expect(upgraded.roles.office.filter((r) => r.isSystem).map((r) => r.key)).toEqual([
        "office_owner",
      ]);
    });
  });

  describe("error cases", () => {
    it("never lets a tenant grant into an office", () => {
      expect(hasOfficeAccess(snapshot(tenantGrant), OFFICE_ID)).toBe(false);
      expect(hasOfficeAccess(snapshot(officeGrant), OFFICE_ID)).toBe(true);
      expect(hasOfficeAccess(null, OFFICE_ID)).toBe(false);
    });

    it("finds nothing for a person with no role", () => {
      expect(hasAnyTenantGrant(snapshot(), TENANT_ID)).toBe(false);
      expect(hasAnyTenantGrant(snapshot(officeGrant), TENANT_ID)).toBe(true);
      // Department and member scopes are not roles.
      const departmentGrant: Grant = {
        scope: { type: "department", tenantId: TENANT_ID, officeId: OFFICE_ID, departmentId: OFFICE_ID },
        permissions: ["office.workspace.read"],
      };
      expect(hasAnyTenantGrant(snapshot(departmentGrant), TENANT_ID)).toBe(false);
    });
  });
});
