import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/config")>()),
  API_MODE: "http",
}));

import { ApiError } from "@/api/errors";
import {
  TenantPortalAccessContextDtoSchema,
  type OfficeDto,
  type SessionResponseDto,
  type TenantPortalAccessContextDto,
  type TenantPortalSummaryDto,
  type TenantWithRoleDto,
} from "@/contracts";
import { DataStore } from "@/lib/data-store";
import { LocalStorageQrewRepository, type QrewRepository } from "@/lib/repository";
import { STORAGE_KEY } from "@/lib/seed-data";
import { EMPTY_DATA, getDefaultStoreData } from "@/lib/store-defaults";
import {
  getDefaultAdminThemeConfig,
  getDefaultPersonalThemeStore,
  PLATFORM_SCOPE_ID,
  resolveActiveTenantIdFromRoute,
  resolveQrewThemeGovernance,
} from "@/lib/theme-governance";
import type { WorkspaceId } from "@/lib/types";
import { getHttpPanelUserInfo } from "@/lib/workspace-http-context";
import {
  buildWorkspaceContext,
  getPanelUserInfo,
  getSidebarConfig,
  type ShellIdentity,
} from "@/lib/workspace-config";
import {
  buildHttpShellData,
  resolveHttpRoute,
  resolveHttpRoleName,
  resolveHttpShellSession,
  shouldFallbackToUniversalMe,
} from "../http-shell-data";

const ME = {
  id: "0190aaaa-0000-7000-8000-000000000001",
  email: "owner@harbor-shop.example",
  name: "Amina Chowdhury",
  emailVerified: true,
  mfaEnabled: false,
};
const IDENTITY: ShellIdentity = { name: ME.name, email: ME.email };

const TENANT: TenantWithRoleDto = {
  id: "0190aaaa-0000-7000-8000-0000000000a1",
  name: "Harbor Shop",
  slug: "harbor-shop",
  status: "active",
  createdAt: "2026-12-01T00:00:00.000Z",
  roleKey: "owner",
  membershipStatus: "active",
};
const PORTAL: TenantPortalSummaryDto = {
  id: TENANT.id,
  name: TENANT.name,
  slug: TENANT.slug,
  status: "active",
};
const OFFICE: OfficeDto = {
  id: "0190aaaa-0000-7000-8000-0000000000b1",
  tenantId: TENANT.id,
  name: "Dockside",
  slug: "dockside",
  status: "active",
  createdAt: "2026-12-01T00:00:00.000Z",
};

const SEED_STRINGS = [
  "Rafiqul",
  "Jack Rahman",
  "Nusrat",
  "meridian",
  "sst.com",
  "Chittagong",
  "Mongla",
  "rafiq@",
  "jack@",
];

const ok = <T>(data: T) => ({ data, error: null, isPending: false });
const pending = { data: undefined, error: null, isPending: true };
const failed = (status: number) => ({
  data: undefined,
  error: new ApiError({ status, code: "X", message: "x" }),
  isPending: false,
});

function httpStore(input: { tenants?: TenantWithRoleDto[]; portal?: boolean; offices?: OfficeDto[] }) {
  return new DataStore(
    { loadSync: () => EMPTY_DATA } as unknown as QrewRepository,
    buildHttpShellData({
      me: ME,
      accountTenants: input.tenants ?? [TENANT],
      portal: input.portal ? PORTAL : null,
      offices: input.offices,
    })
  );
}

describe("resolveHttpRoute", () => {
  describe("happy paths", () => {
    it("resolves a tenant slug through the portal summary", () => {
      const outcome = resolveHttpRoute({ tenantSlug: "harbor-shop" } as never, { portal: ok(PORTAL) });
      expect(outcome).toEqual({
        kind: "resolved",
        resolution: { found: true, ids: { tenantId: TENANT.id } },
      });
    });

    it("resolves an office slug inside the route's tenant through the office list", () => {
      const outcome = resolveHttpRoute(
        { tenantSlug: "harbor-shop", officeSlug: "dockside" } as never,
        { portal: ok(PORTAL), offices: ok([OFFICE]) }
      );
      expect(outcome).toEqual({
        kind: "resolved",
        resolution: { found: true, ids: { tenantId: TENANT.id, officeId: OFFICE.id } },
      });
    });

    it("resolves routes that name no record (account hub, profile)", () => {
      expect(resolveHttpRoute({}, {})).toEqual({
        kind: "resolved",
        resolution: { found: true, ids: {} },
      });
    });
  });

  describe("edge cases", () => {
    it("is loading while the portal summary or office list is pending", () => {
      expect(resolveHttpRoute({ tenantSlug: "harbor-shop" } as never, { portal: pending })).toEqual({
        kind: "loading",
      });
      expect(
        resolveHttpRoute(
          { tenantSlug: "harbor-shop", officeSlug: "dockside" } as never,
          { portal: ok(PORTAL), offices: pending }
        )
      ).toEqual({ kind: "loading" });
    });

    it("never resolves an office that belongs to another tenant", () => {
      const outcome = resolveHttpRoute(
        { tenantSlug: "harbor-shop", officeSlug: "dockside" } as never,
        { portal: ok(PORTAL), offices: ok([{ ...OFFICE, tenantId: "other-tenant" }]) }
      );
      expect(outcome).toEqual({
        kind: "resolved",
        resolution: { found: false, missing: "office" },
      });
    });

    it("treats department and member routes as not found (no API yet)", () => {
      expect(resolveHttpRoute({ deptId: "d1" }, {})).toEqual({
        kind: "resolved",
        resolution: { found: false, missing: "department" },
      });
      expect(resolveHttpRoute({ userId: "u1" }, {})).toEqual({
        kind: "resolved",
        resolution: { found: false, missing: "member" },
      });
    });
  });

  describe("error cases", () => {
    it("reports an unknown slug as not found, never a seed tenant", () => {
      expect(resolveHttpRoute({ tenantSlug: "sst" } as never, { portal: failed(404) })).toEqual({
        kind: "resolved",
        resolution: { found: false, missing: "tenant" },
      });
      expect(
        resolveHttpRoute(
          { tenantSlug: "harbor-shop", officeSlug: "nope" } as never,
          { portal: ok(PORTAL), offices: ok([OFFICE]) }
        )
      ).toEqual({ kind: "resolved", resolution: { found: false, missing: "office" } });
    });

    it("sends a 401 to sign-in and surfaces any other failure as an error", () => {
      expect(resolveHttpRoute({ tenantSlug: "x" } as never, { portal: failed(401) })).toEqual({
        kind: "unauthenticated",
      });
      expect(resolveHttpRoute({ tenantSlug: "x" } as never, { portal: failed(500) }).kind).toBe(
        "error"
      );
    });
  });
});

describe("http mode shell has no demo data", () => {
  const HTTP_WORKSPACES: WorkspaceId[] = [
    "qrew-account",
    "platform",
    "tenant",
    "office",
    "office-config",
  ];

  function renderShell(workspace: WorkspaceId, store: DataStore) {
    const ctx = buildWorkspaceContext(
      store,
      workspace,
      "orders",
      { tenantId: TENANT.id, officeId: OFFICE.id },
      { identity: IDENTITY }
    );
    return {
      ctx,
      sidebar: getSidebarConfig(ctx),
      user: getPanelUserInfo(workspace, ctx, { [workspace]: { name: "Persona Override" } }),
    };
  }

  describe("happy paths", () => {
    it("shows the session user in the sidebar card, footer and topbar menu", () => {
      const { sidebar, user } = renderShell(
        "qrew-account",
        httpStore({ offices: [OFFICE] })
      );
      expect(user).toMatchObject({ name: ME.name, email: ME.email, avatar: "AC" });
      expect(sidebar.identityCard?.name).toBe(ME.name);
      expect(sidebar.userFooter).toMatchObject({ name: ME.name, initials: "AC" });
    });

    it("renders only the Account Hub sidebar item for qrew-account", () => {
      const { sidebar } = renderShell("qrew-account", httpStore({ offices: [OFFICE] }));
      expect(sidebar.items).toHaveLength(1);
      expect(sidebar.items[0]).toMatchObject({
        label: "Account Hub",
        href: "/account/hub",
      });
      expect(sidebar.identityCard?.description).not.toContain("Create organizations here");
    });

    it("builds the tenant and office shell from API records, in e-commerce mode", () => {
      const store = httpStore({ portal: true, offices: [OFFICE] });
      const office = renderShell("office", store);
      expect(office.sidebar.brandName).toBe("Harbor Shop");
      expect(office.sidebar.brandBadge).toBe("Dockside");
      expect(office.sidebar.picker?.options).toEqual([{ value: OFFICE.id, label: "Dockside" }]);
      expect(store.getOfficeWorkspaceConfig(OFFICE.id).mode).toBe("ecommerce");
    });

    it("includes the Dashboard item and Admin Panel footer action in the http office sidebar", () => {
      const store = httpStore({ portal: true, offices: [OFFICE] });
      const { sidebar } = renderShell("office", store);
      const dashboardItem = sidebar.items.find((i) => i.label === "Dashboard");
      expect(dashboardItem).toBeDefined();
      expect(dashboardItem?.href).toMatch(/\/dashboard$/);
      expect(sidebar.items.filter((i) => i.href.endsWith("/orders"))).toHaveLength(1);
      expect(sidebar.footerAction?.href).toMatch(/\/office-admin\/harbor-shop\/dockside\/overview$/);
    });

    it.each(HTTP_WORKSPACES)("renders no seed name, email or domain in %s", (workspace) => {
      const store = httpStore({ portal: true, offices: [OFFICE] });
      const { sidebar, user } = renderShell(workspace, store);
      const rendered = JSON.stringify({ sidebar, user });
      for (const seed of SEED_STRINGS) expect(rendered).not.toContain(seed);
      expect(user.name).toBe(ME.name);
    });
  });

  describe("edge cases", () => {
    it("an account with zero organizations renders no demo tenant in the sidebar", () => {
      const store = httpStore({ tenants: [] });
      const { sidebar } = renderShell("qrew-account", store);
      expect(sidebar.items).toHaveLength(1);
      expect(sidebar.items[0].label).toBe("Account Hub");
      expect(store.getTenants()).toEqual([]);
      expect(JSON.stringify(sidebar)).not.toMatch(/Meridian|SST/i);
    });

    it("carries only the ids the route resolved, never seed ids", () => {
      const store = httpStore({ tenants: [] });
      const ctx = buildWorkspaceContext(store, "qrew-account", "hub", {}, { identity: IDENTITY });
      expect(ctx).toMatchObject({
        tenantId: "",
        officeId: "",
        deptId: "",
        userId: "",
        tenant: null,
        office: null,
      });
    });

    it("does not pick the first tenant or office when the route names none", () => {
      const store = httpStore({ offices: [OFFICE] });
      const ctx = buildWorkspaceContext(store, "qrew-account", "hub", {}, { identity: IDENTITY });
      expect(ctx.tenantId).toBe("");
      expect(ctx.officeId).toBe("");
    });

    it("strips unknown or stale seed ids from ctx in http mode", () => {
      const store = httpStore({ tenants: [] });
      const ctx = buildWorkspaceContext(
        store,
        "qrew-account",
        "hub",
        { tenantId: "seed-tenant-id", officeId: "seed-office-id", deptId: "seed-dept-id" },
        { identity: IDENTITY }
      );
      expect(ctx.tenantId).toBe("");
      expect(ctx.officeId).toBe("");
      expect(ctx.deptId).toBe("");
    });

    it("theme governance falls back to Qrew platform defaults with an empty store", () => {
      const emptyStore = new DataStore(
        { loadSync: () => EMPTY_DATA } as unknown as QrewRepository,
        EMPTY_DATA
      );
      const activeTenantId = resolveActiveTenantIdFromRoute(
        "/account/hub",
        "",
        "qrew-account",
        {},
        emptyStore
      );
      expect(activeTenantId).toBeNull();
      const gov = resolveQrewThemeGovernance({
        pathname: "/account/hub",
        sessionWorkspace: "qrew-account",
        activeTenant: null,
        adminConfig: getDefaultAdminThemeConfig(),
        personalStore: getDefaultPersonalThemeStore(),
      });
      expect(gov.scopeId).toBe(PLATFORM_SCOPE_ID);
      expect(gov.activeTenant).toBeNull();
    });
  });

  describe("error cases", () => {
    it("an unknown tenant id gives no tenant, not a seed tenant", () => {
      const store = httpStore({});
      const ctx = buildWorkspaceContext(
        store,
        "tenant",
        "overview",
        { tenantId: "does-not-exist" },
        { identity: IDENTITY }
      );
      expect(ctx.tenant).toBeNull();
    });
  });
});

describe("http mode store starts empty", () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
        removeItem: (k: string) => void storage.delete(k),
      },
    });
    return () => vi.unstubAllGlobals();
  });

  describe("happy paths", () => {
    it("defaults to no records", () => {
      expect(getDefaultStoreData("http")).toBe(EMPTY_DATA);
      const store = new DataStore();
      expect(store.getTenants()).toEqual([]);
      expect(store.data.users).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("ignores and clears a seeded copy left in localStorage by an older visit", () => {
      storage.set(
        STORAGE_KEY,
        JSON.stringify({
          tenants: [{ id: "seed", name: "Seed Tenant" }],
          offices: [],
          users: [{ id: "u", name: "Rafiqul Islam" }],
        })
      );
      const data = new LocalStorageQrewRepository().loadSync();
      expect(data.tenants).toEqual([]);
      expect(data.users).toEqual([]);
      expect(storage.has(STORAGE_KEY)).toBe(false);
    });

    it("never writes the store back to localStorage", () => {
      const repo = new LocalStorageQrewRepository();
      repo.saveSync({ ...EMPTY_DATA, tenants: [{ id: "x" } as never] });
      expect(storage.has(STORAGE_KEY)).toBe(false);
    });
  });

  describe("error cases", () => {
    it("reset keeps the store empty", () => {
      expect(new LocalStorageQrewRepository().resetSync().tenants).toEqual([]);
    });
  });
});

describe("tenant-member session resolution", () => {
  const MEMBER_CTX: TenantPortalAccessContextDto = TenantPortalAccessContextDtoSchema.parse({
    actorKind: "tenant_member",
    canReturnToUniversalHub: false,
    tenant: {
      id: TENANT.id,
      name: TENANT.name,
      slug: TENANT.slug,
      status: "active",
      createdAt: TENANT.createdAt,
      roleKey: "office_manager",
      membershipStatus: "active",
    },
    membership: {
      id: "0190aaaa-0000-7000-8000-0000000000a1",
      userId: null,
      email: "staff@harbor-shop.example",
      name: "Tariq Mahmud",
      accountType: "tenant_local",
      roleId: "01900000-0000-7000-8000-000000000101",
      roleKey: "office_manager",
      roleName: "Office Manager",
      customRoles: [],
      permissions: ["office.commerce.order.read"],
    },
    entryScope: "office",
    defaultOfficeId: OFFICE.id,
    defaultRedirectPath: `/office/${TENANT.slug}/${OFFICE.slug}/orders`,
  });

  const UNIVERSAL_CTX: TenantPortalAccessContextDto = TenantPortalAccessContextDtoSchema.parse({
    actorKind: "universal_user",
    canReturnToUniversalHub: true,
    tenant: {
      id: TENANT.id,
      name: TENANT.name,
      slug: TENANT.slug,
      status: "active",
      createdAt: TENANT.createdAt,
      roleKey: "owner",
      membershipStatus: "active",
    },
    membership: {
      id: "0190aaaa-0000-7000-8000-0000000000a2",
      userId: ME.id,
      email: ME.email,
      name: ME.name,
      accountType: "universal",
      roleId: "01900000-0000-7000-8000-000000000102",
      roleKey: "owner",
      roleName: "Owner",
      customRoles: [],
      permissions: ["tenant:read"],
    },
    entryScope: "tenant",
    defaultOfficeId: OFFICE.id,
    defaultRedirectPath: `/tenant/${TENANT.slug}/overview`,
  });

  describe("happy paths", () => {
    it("resolves tenant-local member identity from /t/{slug}/access-context without calling /me", () => {
      const tenantCtx = ok(MEMBER_CTX);
      expect(shouldFallbackToUniversalMe(true, tenantCtx)).toBe(false);

      // Even if /me were 401 for a member session, it is never needed or consulted.
      const session = resolveHttpShellSession({
        hasTenantSlug: true,
        tenantAccessContext: tenantCtx,
        me: failed(401),
      });
      expect(session).toEqual({
        kind: "ready",
        identity: {
          id: MEMBER_CTX.membership.id,
          name: MEMBER_CTX.membership.name,
          email: MEMBER_CTX.membership.email,
        },
        accountTenants: [],
      });

      if (session.kind !== "ready") throw new Error("expected ready");
      const store = new DataStore(
        { loadSync: () => EMPTY_DATA } as unknown as QrewRepository,
        buildHttpShellData({
          me: session.identity,
          accountTenants: session.accountTenants,
          portal: PORTAL,
          offices: [OFFICE],
        })
      );
      const ctx = buildWorkspaceContext(
        store,
        "office",
        "orders",
        { tenantId: TENANT.id, officeId: OFFICE.id },
        { identity: { name: session.identity.name, email: session.identity.email } }
      );
      const sidebar = getSidebarConfig(ctx);
      const user = getPanelUserInfo("office", ctx);
      expect(user).toMatchObject({ name: "Tariq Mahmud", email: "staff@harbor-shop.example", avatar: "TM" });
      expect(sidebar.brandName).toBe("Harbor Shop");
      expect(sidebar.brandBadge).toBe("Dockside");
    });

    it("falls back to /me for a universal owner on a tenant route when /t/{slug}/access-context returns 401", () => {
      const tenantCtx = failed(401);
      expect(shouldFallbackToUniversalMe(true, tenantCtx)).toBe(true);

      const session = resolveHttpShellSession({
        hasTenantSlug: true,
        tenantAccessContext: tenantCtx,
        me: ok<SessionResponseDto>({ authenticated: true, user: ME }),
      });
      expect(session).toEqual({
        kind: "ready",
        identity: { id: ME.id, name: ME.name, email: ME.email },
        accountTenants: [],
      });
    });
  });

  describe("edge cases", () => {
    it("resolves when /t/{slug}/access-context returns a universal_user membership", () => {
      const tenantCtx = ok(UNIVERSAL_CTX);
      expect(shouldFallbackToUniversalMe(true, tenantCtx)).toBe(false);
      expect(
        resolveHttpShellSession({
          hasTenantSlug: true,
          tenantAccessContext: tenantCtx,
          me: pending,
        })
      ).toEqual({
        kind: "ready",
        identity: { id: ME.id, name: ME.name, email: ME.email },
        accountTenants: [],
      });
    });

    it("stays loading while /t/{slug}/access-context is pending and does not call /me", () => {
      expect(shouldFallbackToUniversalMe(true, pending)).toBe(false);
      expect(
        resolveHttpShellSession({
          hasTenantSlug: true,
          tenantAccessContext: pending,
          me: pending,
        })
      ).toEqual({ kind: "loading" });
    });

    it("returns not-found on 404 from /t/{slug}/access-context without falling back to /me", () => {
      const tenantCtx = failed(404);
      expect(shouldFallbackToUniversalMe(true, tenantCtx)).toBe(false);
      expect(
        resolveHttpShellSession({
          hasTenantSlug: true,
          tenantAccessContext: tenantCtx,
          me: failed(401),
        })
      ).toEqual({ kind: "not-found" });
    });
  });

  describe("error cases", () => {
    it("returns unauthenticated when both /t/{slug}/access-context and /me fail with 401", () => {
      expect(
        resolveHttpShellSession({
          hasTenantSlug: true,
          tenantAccessContext: failed(401),
          me: failed(401),
        })
      ).toEqual({ kind: "unauthenticated" });
    });

    it("surfaces a 500 from /t/{slug}/access-context as a tenant error with no /me or demo fallback", () => {
      const tenantCtx = failed(500);
      expect(shouldFallbackToUniversalMe(true, tenantCtx)).toBe(false);
      expect(
        resolveHttpShellSession({
          hasTenantSlug: true,
          tenantAccessContext: tenantCtx,
          me: ok<SessionResponseDto>({ authenticated: true, user: ME }),
        })
      ).toMatchObject({ kind: "error", source: "tenant" });
    });
  });
});

describe("role label from the API", () => {
  const offices = [
    { id: "office-a", effectiveRoleName: "Order Staff" },
    { id: "office-b", effectiveRoleName: "Office Manager" },
  ];
  const officeTarget = { tenantSlug: "harbor-shop", officeSlug: "dockside" };
  const label = (workspace: WorkspaceId, roleName: string | undefined) =>
    getHttpPanelUserInfo(workspace, { ...IDENTITY, roleName }).role;

  describe("happy paths", () => {
    it("uses the current office's effective role on office routes", () => {
      const roleName = resolveHttpRoleName({
        target: officeTarget,
        officeId: "office-a",
        offices,
        membershipRoleName: "Tenant Member",
      });
      expect(label("office", roleName)).toBe("Order Staff");
    });
  });

  describe("edge cases", () => {
    it("follows the current office for a member of two offices", () => {
      const roleName = resolveHttpRoleName({ target: officeTarget, officeId: "office-b", offices });
      expect(label("office", roleName)).toBe("Office Manager");
    });

    it("uses the membership role on tenant routes", () => {
      const roleName = resolveHttpRoleName({
        target: { tenantSlug: "harbor-shop" },
        membershipRoleName: "Tenant Owner",
      });
      expect(label("tenant", roleName)).toBe("Tenant Owner");
    });

    it("keeps the fixed labels on account and platform routes", () => {
      expect(resolveHttpRoleName({ target: {} })).toBeUndefined();
      expect(label("platform", undefined)).toBe("Platform Admin");
      expect(label("qrew-account", undefined)).toBe("Qrew Account");
    });
  });

  describe("error cases", () => {
    it("shows no label when my-offices gave nothing", () => {
      const roleName = resolveHttpRoleName({
        target: officeTarget,
        officeId: "office-a",
        membershipRoleName: "Tenant Owner",
      });
      expect(label("office", roleName)).toBe("");
    });

    it("shows no label on a tenant route without a membership, and none on profile", () => {
      expect(resolveHttpRoleName({ target: { tenantSlug: "harbor-shop" } })).toBe("");
      expect(label("office", undefined)).toBe("");
    });
  });
});
