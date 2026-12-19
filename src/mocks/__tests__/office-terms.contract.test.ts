import { describe, expect, it } from "vitest";
import { api } from "@/api";
import { ApiErrorSchema, OfficeTermsDtoSchema } from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstOfficeId(): string {
  const store = getStore();
  const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return office.id;
}

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office Terms MSW contract", () => {
  describe("happy paths", () => {
    it("reads default empty overrides and saves custom tenant/office/member labels", async () => {
      const officeId = firstOfficeId();
      const initial = OfficeTermsDtoSchema.parse(await api.office.terms.get(officeId));
      expect(initial.officeId).toBe(officeId);
      expect(initial.overrides).toEqual({});

      const updated = OfficeTermsDtoSchema.parse(
        await api.office.terms.update(officeId, {
          overrides: {
            tenant: "organization",
            office: "branch",
            offices: "branches",
            member: "staff",
            members: "staff",
          },
        })
      );

      expect(updated.overrides.tenant).toBe("organization");
      expect(updated.overrides.office).toBe("branch");
      expect(updated.overrides.offices).toBe("branches");
      expect(updated.overrides.member).toBe("staff");
    });
  });

  describe("edge cases", () => {
    it("strips blank whitespace overrides back to empty object", async () => {
      const officeId = firstOfficeId();
      const updated = OfficeTermsDtoSchema.parse(
        await api.office.terms.update(officeId, {
          overrides: { tenant: "   ", office: "" },
        })
      );
      expect(updated.overrides).toEqual({});
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR for unknown override keys", async () => {
      const officeId = firstOfficeId();
      const res = await rawRequest(`/offices/${officeId}/terms`, {
        method: "PATCH",
        body: {
          overrides: { unknownKey: "foo" },
        },
      });
      expect(res.status).toBe(422);
      const err = ApiErrorSchema.parse(res.body);
      expect(err.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 404 for unknown officeId", async () => {
      const res = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/terms`);
      expect(res.status).toBe(404);
      const err = ApiErrorSchema.parse(res.body);
      expect(err.error.code).toBe("OFFICE_NOT_FOUND");
    });
  });
});
