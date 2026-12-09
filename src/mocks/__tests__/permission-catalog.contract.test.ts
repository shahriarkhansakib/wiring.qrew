import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  OFFICE_PERMISSION_KEYS,
  PERMISSION_CATALOG_VERSION,
  PermissionCatalogDtoSchema,
  applyCatalogPermissionToggle,
  buildPermissionLookupMaps,
  isCatalogPermissionGranted,
  resolveCanonicalPermissionKey,
} from "@/contracts";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

setupMockApi();

describe("Permission Catalog MSW contract", () => {
  describe("happy paths", () => {
    it("returns the full reconciled catalog matching the contract schema", async () => {
      const { status, body } = await rawRequest("/permission-catalog");
      expect(status).toBe(200);

      const catalog = PermissionCatalogDtoSchema.parse(body);
      expect(catalog.catalogVersion).toBe(PERMISSION_CATALOG_VERSION);
      expect(catalog.scopes.map((s) => s.id)).toEqual(["platform", "tenant", "office"]);

      const viaApi = await api.permissionCatalog.get();
      expect(viaApi).toEqual(catalog);

      const allItems = catalog.scopes.flatMap((s) => s.categories.flatMap((c) => c.permissions));
      const uniqueKeys = new Set(allItems.map((item) => item.key));
      expect(uniqueKeys.size).toBe(allItems.length);
    });

    it("includes every OFFICE_PERMISSION_KEYS entry and core platform/member contract keys", async () => {
      const officeCatalog = PermissionCatalogDtoSchema.parse(
        await api.permissionCatalog.get({ scope: "office" })
      );
      expect(officeCatalog.scopes).toHaveLength(1);
      expect(officeCatalog.scopes[0]?.id).toBe("office");

      const officeKeys = new Set(
        officeCatalog.scopes[0]!.categories.flatMap((c) => c.permissions.map((p) => p.key))
      );
      for (const officeKey of Object.values(OFFICE_PERMISSION_KEYS)) {
        expect(officeKeys.has(officeKey)).toBe(true);
      }
      expect(officeKeys.has("office:workflows:read")).toBe(true);
      expect(officeKeys.has("office:workflows:manage")).toBe(true);
      expect(officeKeys.has("member:workspace:read")).toBe(true);

      const platformCatalog = PermissionCatalogDtoSchema.parse(
        await api.permissionCatalog.get({ scope: "platform" })
      );
      const platformKeys = new Set(
        platformCatalog.scopes[0]!.categories.flatMap((c) => c.permissions.map((p) => p.key))
      );
      for (const expectedKey of [
        "platform:tenants:read",
        "platform:tenants:manage",
        "platform:plans:read",
        "platform:plans:manage",
        "platform:access:read",
        "platform:access:manage",
        "platform:settings:read",
        "platform:settings:manage",
        "platform:themes:manage",
      ]) {
        expect(platformKeys.has(expectedKey)).toBe(true);
      }
    });

    it("filters by scope, type, and search query and maps legacy keys accurately", async () => {
      const dangerOffice = PermissionCatalogDtoSchema.parse(
        await api.permissionCatalog.get({ scope: "office", type: "danger", search: "archive" })
      );
      expect(dangerOffice.scopes).toHaveLength(1);
      const filteredPerms = dangerOffice.scopes[0]!.categories.flatMap((c) => c.permissions);
      expect(filteredPerms.length).toBeGreaterThan(0);
      expect(filteredPerms.every((p) => p.scopeLevel === "office" && p.type === "danger")).toBe(
        true
      );

      const full = await api.permissionCatalog.get();
      const allItems = full.scopes.flatMap((s) => s.categories.flatMap((c) => c.permissions));
      const { byKey, legacyToCanonical } = buildPermissionLookupMaps(allItems);

      expect(resolveCanonicalPermissionKey("file:view", legacyToCanonical)).toBe("office:files:read");
      expect(resolveCanonicalPermissionKey("tenant:view", legacyToCanonical)).toBe(
        "platform:tenants:read"
      );
      expect(resolveCanonicalPermissionKey("office:create", legacyToCanonical)).toBe(
        "platform:offices:create"
      );

      const filesReadItem = byKey.get("office:files:read")!;
      expect(isCatalogPermissionGranted(filesReadItem, new Set(["file:view"]))).toBe(true);

      const updated = applyCatalogPermissionToggle(
        ["file:view", "custom:role:flag"],
        [filesReadItem],
        true
      );
      expect(updated).toContain("office:files:read");
      expect(updated).toContain("custom:role:flag");
      expect(updated).not.toContain("file:view");
    });
  });

  describe("edge cases", () => {
    it("returns an empty scopes list when ?mock_empty=1 is active", async () => {
      setMockControls({ empty: true });
      const res = await rawRequest("/permission-catalog");
      expect(res.status).toBe(200);
      const parsed = PermissionCatalogDtoSchema.parse(res.body);
      expect(parsed.scopes).toEqual([]);
    });

    it("supports legacy-key search, empty search matches, and Unicode/Bangla search terms", async () => {
      const legacyMatch = PermissionCatalogDtoSchema.parse(
        await api.permissionCatalog.get({ search: "CLIENT:VIEW" })
      );
      const legacyKeysFound = legacyMatch.scopes.flatMap((s) =>
        s.categories.flatMap((c) => c.permissions.map((p) => p.key))
      );
      expect(legacyKeysFound).toContain("office:clients:read");

      const banglaNoMatch = PermissionCatalogDtoSchema.parse(
        await api.permissionCatalog.get({ search: "বাংলা-অনুমতি" })
      );
      expect(banglaNoMatch.scopes).toHaveLength(3);
      expect(banglaNoMatch.scopes.every((s) => s.categories.length === 0)).toBe(true);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR for invalid scope, invalid type, oversized search, or unknown query params", async () => {
      const badScope = await rawRequest("/permission-catalog?scope=department");
      expect(badScope.status).toBe(422);
      expect(ApiErrorSchema.parse(badScope.body).error.code).toBe("VALIDATION_ERROR");

      const badType = await rawRequest("/permission-catalog?type=admin");
      expect(badType.status).toBe(422);
      expect(ApiErrorSchema.parse(badType.body).error.code).toBe("VALIDATION_ERROR");

      const unknownParam = await rawRequest("/permission-catalog?unexpectedFlag=true");
      expect(unknownParam.status).toBe(422);
      expect(ApiErrorSchema.parse(unknownParam.body).error.code).toBe("VALIDATION_ERROR");

      const longSearch = await rawRequest(`/permission-catalog?search=${"a".repeat(121)}`);
      expect(longSearch.status).toBe(422);
      expect(ApiErrorSchema.parse(longSearch.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("propagates injected 403, 404, 409, and 500 errors and recovers on retry", async () => {
      for (const status of [403, 404, 409, 500] as const) {
        setMockControls({ errorStatus: status, errorTimes: 1 });
        await expect(api.permissionCatalog.get()).rejects.toMatchObject({
          name: "ApiError",
          status,
        } satisfies Partial<ApiError>);

        const recovered = PermissionCatalogDtoSchema.parse(await api.permissionCatalog.get());
        expect(recovered.scopes).toHaveLength(3);
      }
    });
  });
});
