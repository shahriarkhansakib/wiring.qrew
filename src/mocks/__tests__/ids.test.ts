import { describe, expect, it } from "vitest";
import { UuidV7Schema } from "@/contracts";
import { DEFAULT_DATA } from "@/lib/seed-data";
import { isUuidV7, legacyIdToUuid, uuidToLegacyId } from "../ids";

const SEED_TENANT_IDS = DEFAULT_DATA.tenants.map((t) => t.id);
const SEED_OFFICE_IDS = DEFAULT_DATA.offices.map((o) => o.id);

describe("legacy id bridge (src/mocks/ids.ts)", () => {
  describe("happy paths", () => {
    it("turns every seed tenant and office id into a UUID that passes qrew1's UuidV7 schema", () => {
      for (const legacyId of [...SEED_TENANT_IDS, ...SEED_OFFICE_IDS]) {
        expect(UuidV7Schema.safeParse(legacyIdToUuid(legacyId)).success).toBe(true);
      }
    });

    it("converts a UUID back to the legacy id it came from", () => {
      for (const legacyId of SEED_TENANT_IDS) {
        expect(uuidToLegacyId(legacyIdToUuid(legacyId), SEED_TENANT_IDS)).toBe(legacyId);
      }
    });

    it("gives every seed id its own UUID", () => {
      const all = [...SEED_TENANT_IDS, ...SEED_OFFICE_IDS];
      expect(new Set(all.map(legacyIdToUuid)).size).toBe(all.length);
    });
  });

  describe("edge cases", () => {
    it("is the same across reloads: a fixed legacy id always maps to the same UUID", () => {
      // Pinned values: if these change, every bookmarked or cached UUID breaks.
      expect(legacyIdToUuid("ten_sst")).toBe(legacyIdToUuid("ten_sst"));
      expect(legacyIdToUuid("ten_sst")).toBe("67df83d2-b145-7b69-9f54-43ab8bd6e194");
      expect(legacyIdToUuid("off_ctg_port")).toBe("e3eef246-b288-7ff1-9962-1f637f7de2b7");
    });

    it("passes a legacy id that already is a UUIDv7 through unchanged, both ways", () => {
      const uuid = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";
      expect(legacyIdToUuid(uuid)).toBe(uuid);
      expect(uuidToLegacyId(uuid, [uuid])).toBe(uuid);
    });

    it("handles Bangla, emoji and very long legacy ids", () => {
      for (const legacyId of ["ten_বাংলা", "ten_🚢", `ten_${"x".repeat(500)}`]) {
        const uuid = legacyIdToUuid(legacyId);
        expect(isUuidV7(uuid)).toBe(true);
        expect(uuidToLegacyId(uuid, [legacyId])).toBe(legacyId);
      }
    });

    it("matches an upper-case UUID back to its legacy id", () => {
      const uuid = legacyIdToUuid("ten_apex").toUpperCase();
      expect(uuidToLegacyId(uuid, SEED_TENANT_IDS)).toBe("ten_apex");
    });
  });

  describe("error cases", () => {
    it("returns null for a valid UUIDv7 that no known legacy id maps to", () => {
      expect(uuidToLegacyId("0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b", SEED_TENANT_IDS)).toBeNull();
    });

    it("returns null for a tenant UUID looked up among office ids", () => {
      expect(uuidToLegacyId(legacyIdToUuid("ten_sst"), SEED_OFFICE_IDS)).toBeNull();
    });

    it("returns null for strings that are not UUIDv7", () => {
      expect(uuidToLegacyId("ten_sst", SEED_TENANT_IDS)).toBeNull();
      expect(uuidToLegacyId("", SEED_TENANT_IDS)).toBeNull();
      expect(uuidToLegacyId("6ba7b810-9dad-11d1-80b4-00c04fd430c8", SEED_TENANT_IDS)).toBeNull();
    });
  });
});
