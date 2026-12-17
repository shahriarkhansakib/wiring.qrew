import { describe, expect, it, vi, afterEach } from "vitest";
import { OFFICE_PERMISSION_KEYS, type AccessSnapshotDto } from "@/contracts";
import {
  filterActiveAccountOffices,
  filterActiveAssignedOffices,
  filterActiveMemberships,
  landingHref,
  readViewModePreference,
  resolveLanding,
  writeViewModePreference,
  type LandingOfficeItem,
} from "../landing";

const TENANT_ID = "01960a10-0000-7000-8000-000000000001";
const OTHER_TENANT_ID = "01960a10-0000-7000-8000-000000000002";
const USER_ID = "01960a00-0000-7000-8000-000000000001";

function makeTenantContext(overrides: {
  entryScope?: "tenant" | "office";
  permissions?: string[];
  membershipStatus?: "active" | "suspended" | "revoked";
} = {}) {
  return {
    entryScope: overrides.entryScope ?? "tenant",
    membership: {
      id: USER_ID,
      userId: null,
      email: "member@sst.com",
      name: "Member",
      accountType: "tenant_local" as const,
      roleId: USER_ID,
      roleKey: "staff",
      roleName: "Staff",
      customRoles: [],
      permissions: overrides.permissions ?? [],
    },
    tenant: {
      id: TENANT_ID,
      name: "SST Logistics",
      slug: "sst",
      status: "active" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
      roleKey: "staff",
      membershipStatus: overrides.membershipStatus ?? "active",
    },
  };
}

function makeSnapshot(grants: AccessSnapshotDto["grants"]): AccessSnapshotDto {
  return {
    catalogVersion: "1.0.0",
    subject: { userId: USER_ID, email: "user@qrew.io", name: "User" },
    grants,
    entitlements: [],
    issuedAt: "2026-01-01T00:00:00.000Z",
    expiresAt: "2026-12-31T00:00:00.000Z",
  };
}

const activeOffice1: LandingOfficeItem = {
  id: "01960a20-0000-7000-8000-000000000001",
  slug: "chittagong-store",
  name: "Chittagong Store",
  status: "active",
  assignmentStatus: "active",
  permissions: [OFFICE_PERMISSION_KEYS.ecommerceOrdersRead],
};

const activeOffice2: LandingOfficeItem = {
  id: "01960a20-0000-7000-8000-000000000002",
  slug: "mongla-office",
  name: "Mongla Office",
  status: "active",
  assignmentStatus: "active",
  permissions: [OFFICE_PERMISSION_KEYS.ecommerceProductsRead],
};

describe("resolveLanding", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe("happy paths", () => {
    it("routes universal platform admins to platform dashboard and everyone else to account hub", () => {
      expect(
        resolveLanding({
          entry: "universal",
          accessContext: { principalType: "admin", platformRoleKey: "platform_admin" },
          mode: "http",
        }),
      ).toEqual({ kind: "route", path: "/platform/overview" });

      expect(
        resolveLanding({
          entry: "universal",
          accessContext: { principalType: "admin", platformRoleKey: "super_admin" },
          mode: "mock",
        }),
      ).toEqual({ kind: "route", path: "/platform/overview" });

      expect(
        resolveLanding({
          entry: "universal",
          snapshot: makeSnapshot([{ scope: { type: "platform" }, permissions: ["platform:tenants:read"] }]),
          mode: "http",
        }),
      ).toEqual({ kind: "route", path: "/platform/overview" });

      expect(
        resolveLanding({
          entry: "universal",
          accessContext: { principalType: "user", platformRoleKey: null },
          mode: "http",
        }),
      ).toEqual({ kind: "route", path: "/account/hub" });
    });

    it("Row 1: tenant role with tenant permissions and no office assignment lands on tenant dashboard", () => {
      const owner = makeTenantContext({ entryScope: "tenant", permissions: ["tenant:read"] });
      const res = resolveLanding({
        entry: "tenant-portal",
        tenantSlug: "sst",
        accessContext: owner,
        offices: [],
        mode: "http",
      });
      expect(res).toEqual({ kind: "route", path: "/tenant/sst/overview" });
      expect(landingHref(res)).toBe("/tenant/sst/overview");

      // Owner's implicit un-assigned office rows (assignmentStatus: null) still land on tenant dashboard.
      const implicitOwnerOffice: LandingOfficeItem = { ...activeOffice1, assignmentStatus: null };
      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "sst",
          accessContext: owner,
          offices: [implicitOwnerOffice],
          mode: "http",
        }),
      ).toEqual({ kind: "route", path: "/tenant/sst/overview" });
    });

    it("Row 2: exactly one active office assignment and no tenant permissions lands on that office directly", () => {
      const staff = makeTenantContext({ entryScope: "office", permissions: [] });
      const res = resolveLanding({
        entry: "tenant-portal",
        tenantSlug: "sst",
        accessContext: staff,
        offices: [activeOffice1],
        mode: "http",
      });
      expect(res).toEqual({ kind: "route", path: "/office/sst/chittagong-store/dashboard" });
      expect(landingHref(res)).toBe("/office/sst/chittagong-store/dashboard");
    });

    it("Row 3a: several office assignments and no tenant permissions opens chooser without tenant card", () => {
      const staff = makeTenantContext({ entryScope: "office", permissions: [] });
      const res = resolveLanding({
        entry: "tenant-portal",
        tenantSlug: "sst",
        accessContext: staff,
        offices: [activeOffice1, activeOffice2],
        mode: "http",
      });
      expect(res).toEqual({
        kind: "chooser",
        tenantSlug: "sst",
        showTenantDashboard: false,
        offices: [activeOffice1, activeOffice2],
      });
      expect(landingHref(res)).toBe("/t/sst/workspace");
    });

    it("Row 3b: tenant permissions plus one or more office assignments opens chooser with tenant card", () => {
      const manager = makeTenantContext({ entryScope: "tenant", permissions: ["tenant:read"] });
      const res = resolveLanding({
        entry: "tenant-portal",
        tenantSlug: "sst",
        accessContext: manager,
        offices: [activeOffice1],
        mode: "http",
      });
      expect(res).toEqual({
        kind: "chooser",
        tenantSlug: "sst",
        showTenantDashboard: true,
        offices: [activeOffice1],
      });
      expect(landingHref(res)).toBe("/t/sst/workspace");
    });

    it("Row 4: tenant role that grants nothing and no assignment returns no-access", () => {
      const minimal = makeTenantContext({ entryScope: "tenant", permissions: [] });
      const res = resolveLanding({
        entry: "tenant-portal",
        tenantSlug: "sst",
        accessContext: minimal,
        offices: [],
        mode: "http",
      });
      expect(res).toEqual({ kind: "no-access", tenantSlug: "sst" });
      expect(landingHref(res)).toBe("/t/sst/workspace");
    });
  });

  describe("edge cases", () => {
    it("ignores archived offices and revoked/suspended assignments when deciding single vs chooser", () => {
      const staff = makeTenantContext({ entryScope: "office", permissions: [] });
      const archived: LandingOfficeItem = { ...activeOffice2, status: "archived" };
      const revoked: LandingOfficeItem = { ...activeOffice2, assignmentStatus: "revoked" };
      const suspended: LandingOfficeItem = { ...activeOffice2, assignmentStatus: "suspended" };

      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "sst",
          accessContext: staff,
          offices: [archived, activeOffice1, revoked, suspended],
          mode: "http",
        }),
      ).toEqual({ kind: "route", path: "/office/sst/chittagong-store/dashboard" });

      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "sst",
          accessContext: staff,
          offices: [archived, revoked, suspended],
          mode: "http",
        }),
      ).toEqual({ kind: "no-access", tenantSlug: "sst" });

      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "sst",
          accessContext: staff,
          offices: [{ ...activeOffice1, permissions: [] }],
          mode: "http",
        }),
      ).toEqual({ kind: "no-access", tenantSlug: "sst" });
    });

    it("resolves tenant permissions from AccessSnapshotDto scoped to tenantId", () => {
      const snapshot = makeSnapshot([
        { scope: { type: "tenant", tenantId: OTHER_TENANT_ID }, permissions: ["tenant:read"] },
      ]);
      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "sst",
          snapshot,
          tenantId: TENANT_ID,
          offices: [],
          mode: "http",
        }),
      ).toEqual({ kind: "no-access", tenantSlug: "sst" });

      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "apex",
          snapshot,
          tenantId: OTHER_TENANT_ID,
          offices: [],
          mode: "http",
        }),
      ).toEqual({ kind: "route", path: "/tenant/apex/overview" });
    });

    it("filters active memberships and account offices correctly", () => {
      expect(
        filterActiveMemberships([
          { id: "1", membershipStatus: "active" },
          { id: "2", membershipStatus: "suspended" },
          { id: "3", membershipStatus: "revoked" },
        ]).map((m) => m.id),
      ).toEqual(["1"]);

      expect(
        filterActiveAssignedOffices([
          activeOffice1,
          { ...activeOffice2, assignmentStatus: null },
          { ...activeOffice2, status: "archived" },
          { ...activeOffice2, assignmentStatus: "revoked" },
        ]),
      ).toEqual([activeOffice1]);

      expect(
        filterActiveAccountOffices([
          activeOffice1,
          { ...activeOffice2, assignmentStatus: null },
          { ...activeOffice2, status: "archived" },
          { ...activeOffice2, assignmentStatus: "revoked" },
          { ...activeOffice2, assignmentStatus: "suspended" },
        ]),
      ).toEqual([activeOffice1, { ...activeOffice2, assignmentStatus: null }]);
    });

    it("persists and reads viewMode in localStorage and defaults invalid values to cards", () => {
      const store = new Map<string, string>();
      vi.stubGlobal("window", {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
        },
      });

      expect(readViewModePreference()).toBe("cards");
      writeViewModePreference("list");
      expect(readViewModePreference()).toBe("list");
      store.set("qrew.landing.viewMode", "unexpected");
      expect(readViewModePreference()).toBe("cards");
    });
  });

  describe("error cases", () => {
    it("returns no-access for suspended or revoked tenant memberships even if permissions/offices exist", () => {
      const suspended = makeTenantContext({
        entryScope: "tenant",
        permissions: ["tenant:read"],
        membershipStatus: "suspended",
      });
      const revoked = makeTenantContext({
        entryScope: "office",
        permissions: [],
        membershipStatus: "revoked",
      });

      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "sst",
          accessContext: suspended,
          offices: [activeOffice1],
          mode: "http",
        }),
      ).toEqual({ kind: "no-access", tenantSlug: "sst" });

      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "sst",
          accessContext: revoked,
          offices: [activeOffice1],
          mode: "http",
        }),
      ).toEqual({ kind: "no-access", tenantSlug: "sst" });
    });

    it("falls back safely when accessContext and snapshot are missing", () => {
      expect(resolveLanding({ entry: "universal", accessContext: null, snapshot: null })).toEqual({
        kind: "route",
        path: "/account/hub",
      });
      expect(
        resolveLanding({
          entry: "tenant-portal",
          tenantSlug: "sst",
          accessContext: null,
          snapshot: null,
        }),
      ).toEqual({ kind: "no-access", tenantSlug: "sst" });
    });

    it("handles localStorage errors gracefully without throwing", () => {
      vi.stubGlobal("window", {
        localStorage: {
          getItem: () => {
            throw new Error("SecurityError");
          },
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
        },
      });

      expect(readViewModePreference()).toBe("cards");
      expect(() => writeViewModePreference("list")).not.toThrow();
    });
  });
});
