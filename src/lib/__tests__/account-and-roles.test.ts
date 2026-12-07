import { describe, expect, it } from "vitest";
import { DataStore, slugifyTenantName, type QrewRepository } from "../data-store";
import { parseRouteFromPathname, routes, SEED_SLUGS } from "../routes";
import { DEFAULT_DATA } from "../seed-data";
import type { PlatformStateData } from "../types";
import {
  getBundledPermissions,
  isEligible,
  mergePermissions,
  normalizePermissionsPayload,
} from "@/features/tenant/role-studio-utils";
import { SEED_IDS } from "@/lib/seed-ids";

class MemoryQrewRepository implements QrewRepository {
  private state: PlatformStateData;

  constructor(initial: PlatformStateData = DEFAULT_DATA) {
    this.state = JSON.parse(JSON.stringify(initial)) as PlatformStateData;
  }

  loadSync(): PlatformStateData {
    return JSON.parse(JSON.stringify(this.state)) as PlatformStateData;
  }

  saveSync(data: PlatformStateData): void {
    this.state = JSON.parse(JSON.stringify(data)) as PlatformStateData;
  }

  resetSync(): PlatformStateData {
    this.state = JSON.parse(JSON.stringify(DEFAULT_DATA)) as PlatformStateData;
    return this.loadSync();
  }

  async loadAsync(): Promise<PlatformStateData> {
    return this.loadSync();
  }

  async saveAsync(data: PlatformStateData): Promise<void> {
    this.saveSync(data);
  }
}

function createStore(): DataStore {
  return new DataStore(new MemoryQrewRepository(), DEFAULT_DATA);
}

describe("Qrew Account Hub, Auth & Slug Routes", () => {
  it("parses sign-in, sign-up, account hub, and /t/[slug] routes", () => {
    expect(parseRouteFromPathname(routes.signIn())).toMatchObject({
      workspace: "landing",
      view: "sign-in",
      isLanding: true,
    });
    expect(parseRouteFromPathname(routes.signUp())).toMatchObject({
      workspace: "landing",
      view: "sign-up",
      isLanding: true,
    });
    expect(parseRouteFromPathname(routes.account("hub"))).toMatchObject({
      workspace: "qrew-account",
      view: "hub",
      isLanding: false,
    });
    expect(parseRouteFromPathname(routes.account("tenants"))).toMatchObject({
      workspace: "qrew-account",
      view: "tenants",
      isLanding: false,
    });
    expect(parseRouteFromPathname(routes.tenantPortal(SEED_SLUGS.tenant.meridian))).toMatchObject({
      workspace: "tenant",
      tenantSlug: "meridian-group",
    });
  });

  it("resolves seeded Meridian Group by slug and provisions new slugged tenants from Account Hub", () => {
    const store = createStore();
    const meridian = store.getTenantBySlug("meridian-group");
    expect(meridian?.id).toBe(SEED_IDS.tenant.meridian);
    expect(meridian?.name).toBe("Meridian Group");

    // Default Qrew Account holder starts with Meridian Group (1 org)
    const initialOrgs = store.getTenantsForAccount();
    expect(initialOrgs.map((t) => t.id)).toEqual([SEED_IDS.tenant.meridian]);

    expect(slugifyTenantName("Northstar Logistics!")).toBe("northstar-logistics");

    const created = store.createTenantFromAccountHub({
      name: "Northstar Logistics",
      slug: "northstar-logistics",
    });
    expect(created.slug).toBe("northstar-logistics");
    expect(store.getTenantBySlug("northstar-logistics")?.id).toBe(created.id);
    expect(store.getTenantsForAccount().map((t) => t.id)).toContain(created.id);

    // Duplicate slug rejected
    expect(() =>
      store.createTenantFromAccountHub({
        name: "Northstar Copy",
        slug: "northstar-logistics",
      })
    ).toThrow(/already exists/i);
  });

  it("registers a new demo user with zero initial organizations and signs in existing demo users", () => {
    const store = createStore();
    const registered = store.registerDemoUser({
      name: "Samira Khan",
      email: "samira@northstar.io",
    });
    expect(store.getCurrentUser().email).toBe("samira@northstar.io");
    expect(store.getTenantsForAccount(registered.id, registered.email)).toHaveLength(0);

    const signedIn = store.signInDemoUser({
      email: "rafiqul.islam@meridian.com",
    });
    expect(signedIn.id).toBe(SEED_IDS.user.rafiqAccount);
    expect(store.getTenantsForAccount(signedIn.id, signedIn.email)).toHaveLength(1);
  });
});

describe("Tenant Roles Studio & JSON Permission Catalog", () => {
  it("loads all 300 permissions from bundled permissions.json and filters eligibility by scope", () => {
    const bundled = getBundledPermissions();
    expect(bundled).toHaveLength(300);

    const platformPerm = bundled.find((p) => p.scopeType === "platform");
    const tenantPerm = bundled.find((p) => p.scopeType === "tenant" && p.key !== "tenant.owner.transfer");
    const officePerm = bundled.find((p) => p.scopeType === "office");
    const inactivePerm = bundled.find((p) => !p.isActive);
    const ownerTransfer = bundled.find((p) => p.key === "tenant.owner.transfer");

    expect(platformPerm).toBeDefined();
    expect(tenantPerm).toBeDefined();
    expect(officePerm).toBeDefined();
    expect(inactivePerm).toBeDefined();
    expect(ownerTransfer).toBeDefined();

    expect(isEligible(platformPerm!, "tenant")).toBe(false);
    expect(isEligible(tenantPerm!, "tenant")).toBe(true);
    expect(isEligible(tenantPerm!, "office")).toBe(false);
    expect(isEligible(officePerm!, "office")).toBe(true);
    expect(isEligible(inactivePerm!, "tenant")).toBe(false);
    expect(isEligible(ownerTransfer!, "tenant")).toBe(false);

    const normalized = normalizePermissionsPayload({
      permissions: [{ key: "custom.shipment.approve", scopeType: "tenant" }],
    });
    const merged = mergePermissions(bundled, normalized);
    expect(merged).toHaveLength(301);
  });

  it("creates, updates, renames, deletes custom roles and exposes them to TenantMembersView", () => {
    const store = createStore();

    const created = store.createTenantStudioRole(SEED_IDS.tenant.sst, {
      name: "Compliance Reviewer",
      key: "compliance-reviewer",
      color: "#9b59b6",
      scopeType: "tenant",
      permissions: ["tenant.read", "shared.audit.event.read"],
    });

    expect(created.name).toBe("Compliance Reviewer");
    expect(
      store.getAssignableTenantRoles(SEED_IDS.tenant.sst).some((r) => r.name === "Compliance Reviewer" && r.isCustom)
    ).toBe(true);

    // Assign custom role to a tenant member
    const added = store.addTenantMember(SEED_IDS.tenant.sst, {
      name: "Custom Role Assignee",
      email: "assignee@sst.com",
      tenantRole: "Compliance Reviewer",
    });
    expect(added.tenantRole).toBe("Compliance Reviewer");

    // Renaming custom role keeps existing member assignment synchronized
    const updated = store.updateTenantStudioRole(SEED_IDS.tenant.sst, created.id, {
      name: "Senior Compliance",
      permissions: ["tenant.read"],
    });
    expect(updated?.name).toBe("Senior Compliance");
    const refreshedMember = store
      .getTenantMembers(SEED_IDS.tenant.sst)
      .find((m) => m.user.email === "assignee@sst.com");
    expect(refreshedMember?.tenantRole).toBe("Senior Compliance");

    // System presets cannot be edited or deleted
    expect(() =>
      store.updateTenantStudioRole(SEED_IDS.tenant.sst, "3f20ebab-bec6-7ee5-b360-0df549f3947d", { name: "Hacked" })
    ).toThrow(/read-only/i);
    expect(() => store.deleteTenantStudioRole(SEED_IDS.tenant.sst, "3f20ebab-bec6-7ee5-b360-0df549f3947d")).toThrow(/cannot be deleted/i);

    // Custom role can be deleted
    expect(store.deleteTenantStudioRole(SEED_IDS.tenant.sst, created.id)).toBe(true);
    expect(
      store.getAssignableTenantRoles(SEED_IDS.tenant.sst).some((r) => r.name === "Senior Compliance")
    ).toBe(false);
  });
});
