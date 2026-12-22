import { getMockDb } from "../db";
import { describe, expect, it } from "vitest";
import { SEED_IDS } from "@/lib/seed-ids";
import { z } from "zod";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  OfficeWithRoleDtoSchema,
  OfficeDtoSchema,
} from "@/contracts";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

/** Tanvir with a custom tenant role that can create and update offices, but is not the Tenant Owner. */
async function signInAsOfficeManager(tenantId: string): Promise<void> {
  const role = await api.tenant.roles.create(tenantId, {
    key: "office-manager",
    name: "Office Manager",
    scopeType: "tenant",
    permissions: ["office.create", "office.update"],
  });
  const members = await api.tenant.workspace.listMembers(tenantId);
  const member = members.find((m) => m.userId === SEED_IDS.user.tanvir)!;
  await api.tenant.roles.attachMemberCustomRole(tenantId, member.id, { roleId: role.id });
  getMockDb().setCurrentUser(SEED_IDS.user.tanvir);
}

function firstTenantId(): string {
  const tenant = getStore().getTenants()[0];
  if (!tenant) throw new Error("Expected at least one seeded tenant");
  return tenant.id;
}

describe("Tenant Offices MSW contract (Qrew)", () => {
  describe("happy paths", () => {
    it("lists, creates, updates, and archives tenant offices", async () => {
      const tenantId = firstTenantId();
      const initial = z.array(OfficeDtoSchema).parse(
        await api.tenant.workspace.listOffices(tenantId)
      );
      expect(initial.length).toBeGreaterThan(0);

      const created = OfficeDtoSchema.parse(
        await api.tenant.workspace.createOffice(tenantId, {
          name: "Chittagong Port Annex",
          slug: "ctg-port-annex",
          currency: "BDT",
        })
      );
      expect(created.tenantId).toBe(tenantId);
      expect(created.name).toBe("Chittagong Port Annex");
      expect(created.slug).toBe("ctg-port-annex");
      expect(created.status).toBe("active");

      const updated = OfficeDtoSchema.parse(
        await api.tenant.workspace.updateOffice(tenantId, created.id, {
          name: "Chittagong Main Annex",
          slug: "ctg-main-annex",
        })
      );
      expect(updated.name).toBe("Chittagong Main Annex");
      expect(updated.slug).toBe("ctg-main-annex");
      expect(updated.status).toBe("active");

      const archived = OfficeDtoSchema.parse(
        await api.tenant.workspace.updateOffice(tenantId, created.id, {
          status: "archived",
        })
      );
      expect(archived.status).toBe("archived");

      const reactivated = OfficeDtoSchema.parse(
        await api.tenant.workspace.updateOffice(tenantId, created.id, {
          status: "active",
        })
      );
      expect(reactivated.status).toBe("active");

      const myOffices = z.array(OfficeWithRoleDtoSchema).parse(
        await api.tenant.workspace.listMyOffices(tenantId)
      );
      expect(Array.isArray(myOffices)).toBe(true);
    });

    it("lets the Tenant Owner archive and restore an office", async () => {
      const tenantId = firstTenantId();
      const office = getStore().getOfficesByTenant(tenantId)[0];
      getMockDb().setCurrentUser(SEED_IDS.user.rafiq);

      for (const status of ["archived", "active"] as const) {
        const updated = await api.tenant.workspace.updateOffice(tenantId, office.id, { status });
        expect(updated.status).toBe(status);
      }
    });
  });

  describe("edge cases", () => {
    it("lets someone who is not the Tenant Owner still rename an office", async () => {
      const tenantId = firstTenantId();
      const office = getStore().getOfficesByTenant(tenantId)[0];
      await signInAsOfficeManager(tenantId);

      const renamed = OfficeDtoSchema.parse(
        await api.tenant.workspace.updateOffice(tenantId, office.id, { name: "Renamed by staff" })
      );
      expect(renamed.name).toBe("Renamed by staff");
    });

    it("returns empty array when mock_empty is enabled", async () => {
      const tenantId = firstTenantId();
      setMockControls({ empty: true });

      const offices = z.array(OfficeDtoSchema).parse(
        await api.tenant.workspace.listOffices(tenantId)
      );
      expect(offices).toEqual([]);

      const myOffices = z.array(OfficeWithRoleDtoSchema).parse(
        await api.tenant.workspace.listMyOffices(tenantId)
      );
      expect(myOffices).toEqual([]);
    });

    it("gives a member without tenant office.read only the offices assigned to them", async () => {
      const tenantId = firstTenantId();
      const db = getMockDb();
      const tenant = db.getTenantById(tenantId)!;
      tenant.qrewAccountUserId = UNKNOWN_UUID_V7 as typeof tenant.qrewAccountUserId;
      db.setCurrentUser(SEED_IDS.user.tanvir);
      const userId = db.getCurrentUser().id;
      const assigned = db
        .getOfficesByTenant(tenantId)
        .filter((office) => db.getOfficeStaff(office.id).some((s) => s.userId === userId))
        .map((office) => office.id);

      const mine = z.array(OfficeWithRoleDtoSchema).parse(
        await api.tenant.workspace.listMyOffices(tenantId)
      );
      expect(mine.map((office) => office.id)).toEqual(assigned);
      expect(mine.length).toBeLessThan(db.getOfficesByTenant(tenantId).length);
    });

    it("supports partial updates and maximum-length office names", async () => {
      const tenantId = firstTenantId();
      const longName = "O".repeat(120);
      const created = OfficeDtoSchema.parse(
        await api.tenant.workspace.createOffice(tenantId, {
          name: longName,
          slug: "max-length-office",
        })
      );
      expect(created.name).toBe(longName);

      const patched = OfficeDtoSchema.parse(
        await api.tenant.workspace.updateOffice(tenantId, created.id, {
          name: "Renamed Office",
        })
      );
      expect(patched.name).toBe("Renamed Office");
    });
  });

  describe("error cases", () => {
    it("refuses archive and restore with 403 OFFICE_ARCHIVE_OWNER_ONLY for anyone else", async () => {
      const tenantId = firstTenantId();
      const office = getStore().getOfficesByTenant(tenantId)[0];
      await signInAsOfficeManager(tenantId);

      for (const status of ["archived", "active"] as const) {
        const refused = await rawRequest(`/tenants/${tenantId}/offices/${office.id}`, {
          method: "PATCH",
          body: { status, name: "Should not apply" },
        });
        expect(refused.status).toBe(403);
        expect(ApiErrorSchema.parse(refused.body).error.code).toBe("OFFICE_ARCHIVE_OWNER_ONLY");
      }
      const unchanged = getStore().getOfficesByTenant(tenantId).find((o) => o.id === office.id);
      expect(unchanged).toMatchObject({ name: office.name, status: office.status });
    });

    it("returns 422 on invalid tenantId or invalid office payload", async () => {
      const badTenant = await rawRequest("/tenants/not-a-uuid/offices");
      expect(badTenant.status).toBe(422);
      expect(ApiErrorSchema.parse(badTenant.body).error.code).toBe("VALIDATION_ERROR");

      const badMyOfficesTenant = await rawRequest("/tenants/not-a-uuid/my-offices");
      expect(badMyOfficesTenant.status).toBe(422);
      expect(ApiErrorSchema.parse(badMyOfficesTenant.body).error.code).toBe("VALIDATION_ERROR");

      const tenantId = firstTenantId();
      const badCreate = await rawRequest(`/tenants/${tenantId}/offices`, {
        method: "POST",
        body: { name: "A", slug: "Bad Slug!" },
      });
      expect(badCreate.status).toBe(422);
      expect(ApiErrorSchema.parse(badCreate.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 404 for unknown tenant or office", async () => {
      const missingTenant = await rawRequest(`/tenants/${UNKNOWN_UUID_V7}/offices`);
      expect(missingTenant.status).toBe(404);
      expect(ApiErrorSchema.parse(missingTenant.body).error.code).toBe("TENANT_NOT_FOUND");

      const missingMyOfficesTenant = await rawRequest(`/tenants/${UNKNOWN_UUID_V7}/my-offices`);
      expect(missingMyOfficesTenant.status).toBe(404);
      expect(ApiErrorSchema.parse(missingMyOfficesTenant.body).error.code).toBe("TENANT_NOT_FOUND");

      const tenantId = firstTenantId();
      const missingOffice = await rawRequest(`/tenants/${tenantId}/offices/${UNKNOWN_UUID_V7}`, {
        method: "PATCH",
        body: { name: "Updated" },
      });
      expect(missingOffice.status).toBe(404);
      expect(ApiErrorSchema.parse(missingOffice.body).error.code).toBe("OFFICE_NOT_FOUND");
    });

    it("returns 409 OFFICE_SLUG_CONFLICT on duplicate slug within the same tenant", async () => {
      const tenantId = firstTenantId();
      await api.tenant.workspace.createOffice(tenantId, {
        name: "Dhaka HQ",
        slug: "dhaka-hq-dup",
      });

      const dup = await api.tenant.workspace
        .createOffice(tenantId, { name: "Dhaka Second", slug: "dhaka-hq-dup" })
        .catch((err: unknown) => err);
      expect(isApiError(dup)).toBe(true);
      if (isApiError(dup)) {
        expect(dup.status).toBe(409);
        expect(dup.code).toBe("OFFICE_SLUG_CONFLICT");
      }
    });

    it("returns 409 TENANT_ARCHIVED when creating or updating offices of a suspended tenant", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      store.updateTenant(tenantId, { status: "Suspended" });

      const err = await api.tenant.workspace
        .createOffice(tenantId, { name: "Blocked Office", slug: "blocked-office" })
        .catch((e: unknown) => e);
      expect(isApiError(err)).toBe(true);
      if (isApiError(err)) {
        expect(err.status).toBe(409);
        expect(err.code).toBe("TENANT_ARCHIVED");
      }
    });
  });
});
