import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  PlatformRoleListResponseSchema,
  PlatformUserDtoSchema,
  PlatformUserListResponseSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { getMockDb } from "../db";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

setupMockApi();

const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

describe("Platform Access MSW contract", () => {
  describe("happy paths", () => {
    it("lists platform users and platform roles matching the contract", async () => {
      const users = PlatformUserListResponseSchema.parse(
        await api.superAdmin.platformAccess.listUsers()
      );
      const roles = PlatformRoleListResponseSchema.parse(
        await api.superAdmin.platformAccess.listRoles()
      );

      expect(users.length).toBeGreaterThan(0);
      expect(roles.map((r) => r.name)).toEqual([
        "Platform Owner",
        "Platform Admin",
        "Platform User",
      ]);
      expect(users.every((u) => u.mfaEnrolled)).toBe(true);
    });

    it("creates, updates role/status, and removes a platform administrator", async () => {
      const created = PlatformUserDtoSchema.parse(
        await api.superAdmin.platformAccess.createUser({
          name: "Nadia Rahman",
          email: "nadia@qrew.io",
          platformRole: "Platform Admin",
        })
      );
      expect(created.platformRole).toBe("Platform Admin");
      expect(created.status).toBe("active");

      const updated = PlatformUserDtoSchema.parse(
        await api.superAdmin.platformAccess.updateUser(created.id, {
          name: "Nadia K. Rahman",
          platformRole: "Platform User",
          status: "suspended",
        })
      );
      expect(updated.name).toBe("Nadia K. Rahman");
      expect(updated.platformRole).toBe("Platform User");
      expect(updated.status).toBe("suspended");

      const reactivated = PlatformUserDtoSchema.parse(
        await api.superAdmin.platformAccess.updateUser(created.id, {
          status: "active",
        })
      );
      expect(reactivated.status).toBe("active");

      await expect(
        api.superAdmin.platformAccess.deleteUser(created.id)
      ).resolves.toBeUndefined();

      const afterDelete = await api.superAdmin.platformAccess.listUsers();
      expect(afterDelete.some((u) => u.id === created.id)).toBe(false);
    });

    it("allows demoting a Platform Owner when another active Platform Owner exists", async () => {
      const secondOwner = await api.superAdmin.platformAccess.createUser({
        name: "Backup Owner",
        email: "backup.owner@qrew.io",
        platformRole: "Platform Owner",
      });
      expect(secondOwner.platformRole).toBe("Platform Owner");

      const demoted = PlatformUserDtoSchema.parse(
        await api.superAdmin.platformAccess.updateUser(SEED_IDS.user.sakib, {
          platformRole: "Platform Admin",
        })
      );
      expect(demoted.platformRole).toBe("Platform Admin");
    });
  });

  describe("edge cases", () => {
    it("returns empty arrays when ?mock_empty=1 is active", async () => {
      setMockControls({ empty: true });
      const resUsers = await rawRequest("/super-admin/platform-users");
      expect(resUsers.status).toBe(200);
      expect(PlatformUserListResponseSchema.parse(resUsers.body)).toEqual([]);

      const resRoles = await rawRequest("/super-admin/platform-roles");
      expect(resRoles.status).toBe(200);
      expect(PlatformRoleListResponseSchema.parse(resRoles.body)).toEqual([]);
    });

    it("accepts long Unicode and Bangla administrator names and uppercase UUID paths", async () => {
      const created = PlatformUserDtoSchema.parse(
        await api.superAdmin.platformAccess.createUser({
          name: "সাইফুর রহমান চৌধুরী (SuperOps)",
          email: "SAIFUR@QREW.IO",
          platformRole: "Platform User",
        })
      );
      expect(created.name).toContain("সাইফুর রহমান");

      const upperPathRes = await rawRequest(
        `/super-admin/platform-users/${created.id.toUpperCase()}`,
        {
          method: "PATCH",
          body: { platformRole: "Platform Admin" },
        }
      );
      expect(upperPathRes.status).toBe(200);
      expect(PlatformUserDtoSchema.parse(upperPathRes.body).platformRole).toBe("Platform Admin");
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR for unknown platformRole, bad email, empty PATCH, or invalid UUID", async () => {
      const unknownRoleOnCreate = await rawRequest("/super-admin/platform-users", {
        method: "POST",
        body: {
          name: "Test User",
          email: "test.role@qrew.io",
          platformRole: "Nonexistent Role",
        },
      });
      expect(unknownRoleOnCreate.status).toBe(422);
      const parsedUnknownCreate = ApiErrorSchema.parse(unknownRoleOnCreate.body);
      expect(parsedUnknownCreate.error.code).toBe("VALIDATION_ERROR");
      expect(parsedUnknownCreate.error.details?.[0]?.field).toBe("platformRole");

      const unknownRoleOnPatch = await rawRequest(
        `/super-admin/platform-users/${SEED_IDS.user.mina}`,
        {
          method: "PATCH",
          body: { platformRole: "Root Hacker" },
        }
      );
      expect(unknownRoleOnPatch.status).toBe(422);
      expect(ApiErrorSchema.parse(unknownRoleOnPatch.body).error.code).toBe("VALIDATION_ERROR");

      const emptyPatch = await rawRequest(
        `/super-admin/platform-users/${SEED_IDS.user.mina}`,
        {
          method: "PATCH",
          body: {},
        }
      );
      expect(emptyPatch.status).toBe(422);
      expect(ApiErrorSchema.parse(emptyPatch.body).error.code).toBe("VALIDATION_ERROR");

      const badId = await rawRequest("/super-admin/platform-users/not-a-uuid", {
        method: "PATCH",
        body: { platformRole: "Platform User" },
      });
      expect(badId.status).toBe(422);
      expect(ApiErrorSchema.parse(badId.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 400 for malformed JSON body and 404 for unknown userId", async () => {
      const badJson = await rawRequest("/super-admin/platform-users", {
        method: "POST",
        rawBody: "{bad-json",
      });
      expect(badJson.status).toBe(400);
      expect(ApiErrorSchema.parse(badJson.body).error.code).toBe("VALIDATION_ERROR");

      const missingPatch = await rawRequest(`/super-admin/platform-users/${UNKNOWN_UUID}`, {
        method: "PATCH",
        body: { name: "Ghost" },
      });
      expect(missingPatch.status).toBe(404);
      expect(ApiErrorSchema.parse(missingPatch.body).error.code).toBe("PLATFORM_USER_NOT_FOUND");

      const missingDelete = await rawRequest(`/super-admin/platform-users/${UNKNOWN_UUID}`, {
        method: "DELETE",
      });
      expect(missingDelete.status).toBe(404);
      expect(ApiErrorSchema.parse(missingDelete.body).error.code).toBe("PLATFORM_USER_NOT_FOUND");
    });

    it("returns 409 EMAIL_ALREADY_REGISTERED on duplicate email (case-insensitive)", async () => {
      const dup = await rawRequest("/super-admin/platform-users", {
        method: "POST",
        body: {
          name: "Duplicate Sakib",
          email: "SAKIB@QREW.IO",
          platformRole: "Platform User",
        },
      });
      expect(dup.status).toBe(409);
      const parsed = ApiErrorSchema.parse(dup.body);
      expect(parsed.error.code).toBe("EMAIL_ALREADY_REGISTERED");
      expect(parsed.error.details?.[0]?.field).toBe("email");
    });

    it("returns 409 PLATFORM_ROLE_CONFLICT when assigning Platform Owner to a Tenant Admin", async () => {
      const conflict = await rawRequest(`/super-admin/platform-users/${SEED_IDS.user.rafiq}`, {
        method: "PATCH",
        body: { platformRole: "Platform Owner" },
      });
      expect(conflict.status).toBe(409);
      expect(ApiErrorSchema.parse(conflict.body).error.code).toBe("PLATFORM_ROLE_CONFLICT");
    });

    it("returns 409 LAST_PLATFORM_ADMIN when demoting, suspending, or deleting the last active admin", async () => {
      const demoteOwner = await rawRequest(`/super-admin/platform-users/${SEED_IDS.user.sakib}`, {
        method: "PATCH",
        body: { platformRole: "Platform Admin" },
      });
      expect(demoteOwner.status).toBe(409);
      expect(ApiErrorSchema.parse(demoteOwner.body).error.code).toBe("LAST_PLATFORM_ADMIN");

      const suspendOwner = await rawRequest(`/super-admin/platform-users/${SEED_IDS.user.sakib}`, {
        method: "PATCH",
        body: { status: "suspended" },
      });
      expect(suspendOwner.status).toBe(409);
      expect(ApiErrorSchema.parse(suspendOwner.body).error.code).toBe("LAST_PLATFORM_ADMIN");

      const deleteOwner = await rawRequest(`/super-admin/platform-users/${SEED_IDS.user.sakib}`, {
        method: "DELETE",
      });
      expect(deleteOwner.status).toBe(409);
      expect(ApiErrorSchema.parse(deleteOwner.body).error.code).toBe("LAST_PLATFORM_ADMIN");

      // Also verify combined active Platform Owner + Platform Admin protection when no active owner exists
      const db = getMockDb();
      const sakib = db.data.users.find((u) => u.id === SEED_IDS.user.sakib);
      if (sakib) sakib.status = "Suspended";

      const deleteLastAdmin = await rawRequest(
        `/super-admin/platform-users/${SEED_IDS.user.mina}`,
        { method: "DELETE" }
      );
      expect(deleteLastAdmin.status).toBe(409);
      expect(ApiErrorSchema.parse(deleteLastAdmin.body).error.code).toBe("LAST_PLATFORM_ADMIN");
    });
  });
});
