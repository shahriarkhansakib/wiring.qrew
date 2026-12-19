import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ACTIVE_OFFICE_MODULE_KEYS,
  AccessSnapshotDtoSchema,
  ApiErrorSchema,
  PermissionKeySchema,
} from "@/contracts";
import { can } from "@/lib/access";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { server } from "../node";
import { rawRequest, setupMockApi, TEST_API_BASE_URL } from "./helpers";

const getStore = setupMockApi();

describe("GET /api/v1/me/access contract", () => {
  describe("happy paths", () => {
    it.each([
      { label: "Sakib (Platform Owner)", userId: SEED_IDS.user.sakib },
      { label: "Mina (Platform Admin)", userId: SEED_IDS.user.mina },
      { label: "Rafiq (Tenant Admin)", userId: SEED_IDS.user.rafiq },
      { label: "Jack (Office Supervisor)", userId: SEED_IDS.user.jack },
      { label: "Nusrat (Office Staff)", userId: SEED_IDS.user.nusrat },
      { label: "Tanvir (Office Staff)", userId: SEED_IDS.user.tanvir },
      { label: "Tariq (Apex Tenant Admin)", userId: SEED_IDS.user.tariq },
      { label: "Fahim (Apex Operations Lead)", userId: SEED_IDS.user.fahim },
      { label: "Rafiq Account (Meridian Admin)", userId: SEED_IDS.user.rafiqAccount },
    ])("parses AccessSnapshotDtoSchema with canonical keys for $label", async ({ userId }) => {
      getStore().setCurrentUser(userId);
      const { status, body } = await rawRequest("/me/access");
      expect(status).toBe(200);

      const snapshot = AccessSnapshotDtoSchema.parse(body);
      expect(snapshot.subject.userId).toBe(userId);
      expect(Date.parse(snapshot.expiresAt)).toBeGreaterThan(Date.parse(snapshot.issuedAt));

      for (const grant of snapshot.grants) {
        for (const permission of grant.permissions) {
          expect(PermissionKeySchema.safeParse(permission).success).toBe(true);
        }
      }
    });

    it("evaluates host-flattened grants accurately for Platform Owner, Tenant Admin, and Office Staff", async () => {
      // Platform Owner (Sakib)
      getStore().setCurrentUser(SEED_IDS.user.sakib);
      const sakibSnap = await api.account.getAccessSnapshot();
      expect(can(sakibSnap, "platform.tenant.manage", { type: "platform" })).toEqual({
        allowed: true,
      });
      expect(can(sakibSnap, "platform.member.add", { type: "platform" })).toEqual({
        allowed: true,
      });
      expect(
        can(sakibSnap, "office.custom_field.read", {
          type: "office",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        })
      ).toEqual({ allowed: true });

      // Tenant Admin (Rafiq) — SST allowed, Apex denied
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      const rafiqSnap = await api.account.getAccessSnapshot();
      expect(
        can(rafiqSnap, "office.ops.file.update", {
          type: "office",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        })
      ).toEqual({ allowed: true });
      expect(
        can(rafiqSnap, "office.ops.file.update", {
          type: "office",
          tenantId: SEED_IDS.tenant.apex,
          officeId: SEED_IDS.office.dhaka,
        })
      ).toEqual({ allowed: false, reason: "no-grant" });

      // Office Staff (Nusrat) — member task allowed, platform & tenant admin denied
      getStore().setCurrentUser(SEED_IDS.user.nusrat);
      const nusratSnap = await api.account.getAccessSnapshot();
      expect(
        can(nusratSnap, "office.workspace.task.read", {
          type: "member",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
          userId: SEED_IDS.user.nusrat,
        })
      ).toEqual({ allowed: true });
      expect(can(nusratSnap, "platform.tenant.read", { type: "platform" })).toEqual({
        allowed: false,
        reason: "no-grant",
      });
      expect(
        can(nusratSnap, "office.custom_field.read", {
          type: "office",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        })
      ).toEqual({ allowed: false, reason: "no-grant" });
    });
  });

  describe("edge cases", () => {
    it("enables all active atomic modules for every office in the snapshot", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      const snapshot = await api.account.getAccessSnapshot();
      const offices = getStore().getOfficesByTenant(SEED_IDS.tenant.sst);

      expect(snapshot.entitlements.map((e) => e.officeId)).toEqual(
        expect.arrayContaining(offices.map((o) => o.id))
      );
      expect(
        snapshot.entitlements.every((e) =>
          ACTIVE_OFFICE_MODULE_KEYS.every((key) => e.modules.includes(key))
        )
      ).toBe(true);
    });

    it("returns self member grant without tenant/office scope for an unassigned user", async () => {
      const created = getStore().createPlatformUser({
        name: "Unassigned User",
        email: "unassigned@qrew.io",
        platformRole: "Platform User",
      });
      getStore().setCurrentUser(created.id);

      const snapshot = await api.account.getAccessSnapshot();
      expect(snapshot.grants).toHaveLength(1);
      expect(snapshot.grants[0]?.scope).toEqual({ type: "member", userId: created.id });
      expect(
        can(snapshot, "office.workspace.read", { type: "member", userId: created.id })
      ).toEqual({ allowed: true });
    });
  });

  describe("error cases", () => {
    it("surfaces injected 401 UNAUTHORIZED error envelope as ApiError", async () => {
      setMockControls({ errorStatus: 401 });
      const err = await api.account.getAccessSnapshot().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(401);
      expect((err as ApiError).code).toBe("UNAUTHORIZED");
    });

    it("rejects with INVALID_RESPONSE when /me/access payload violates AccessSnapshotDtoSchema", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/me/access`, () =>
          HttpResponse.json({
            catalogVersion: "bad-version",
            grants: [],
          })
        )
      );
      const err = await api.account.getAccessSnapshot().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).code).toBe("INVALID_RESPONSE");
    });

    it("returns standard ApiError envelope on injected 403", async () => {
      setMockControls({ errorStatus: 403 });
      const { status, body } = await rawRequest("/me/access");
      expect(status).toBe(403);
      expect(ApiErrorSchema.parse(body).error.code).toBe("FORBIDDEN");
    });
  });
});
