import { describe, expect, it } from "vitest";
import { AccessSnapshotDtoSchema, ApiErrorSchema } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const rolesPath = (officeId: string) =>
  `/tenants/${SEED_IDS.tenant.sst}/offices/${officeId}/roles`;

describe("Office membership guard (ADR-0011)", () => {
  describe("happy paths", () => {
    it("lets an assigned member through to the office route", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      expect((await rawRequest(rolesPath(SEED_IDS.office.chittagong))).status).toBe(200);
    });
  });

  describe("edge cases", () => {
    it("gives an assigned member with no role no office grant", async () => {
      const store = getStore();
      for (const staff of store.data.officeStaff) {
        if (staff.userId === SEED_IDS.user.tanvir) staff.officeRole = "";
      }
      store.setCurrentUser(SEED_IDS.user.tanvir);
      const snapshot = AccessSnapshotDtoSchema.parse((await rawRequest("/me/access")).body);
      expect(snapshot.grants.some((g) => g.scope.type === "office")).toBe(false);
    });

    it("leaves an unknown office to the handler", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      const res = await rawRequest(rolesPath("019a0000-0000-7000-8000-0000000000ff"));
      expect(res.status).toBe(404);
    });
  });

  describe("error cases", () => {
    it("refuses a Tenant Owner who is not assigned to the office", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      const res = await rawRequest(rolesPath(SEED_IDS.office.mongla));
      expect(res.status).toBe(403);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("FORBIDDEN");
    });

    it("refuses as soon as the assignment ends", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.tanvir);
      expect((await rawRequest(rolesPath(SEED_IDS.office.mongla))).status).not.toBe(403);

      for (const staff of store.data.officeStaff) {
        if (staff.userId === SEED_IDS.user.tanvir) staff.status = "Revoked";
      }
      expect((await rawRequest(rolesPath(SEED_IDS.office.mongla))).status).toBe(403);
    });
  });
});
