import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  OFFICE_ERROR_CODES,
  OfficeClientDtoSchema,
  OfficeStaffDtoSchema,
  PaginatedOfficeClientsResponseSchema,
  PaginatedOfficeStaffsResponseSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function seededOffices() {
  const store = getStore();
  return store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id));
}

function firstOfficeId(): string {
  const office = seededOffices()[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return office.id;
}

function secondOfficeId(): string {
  const office = seededOffices()[1];
  if (!office) throw new Error("Expected at least two seeded offices");
  return office.id;
}

describe("Office Records (Clients & Staffs) MSW contract", () => {
  describe("happy paths", () => {
    it("lists, creates, updates, and soft-archives clients and updates staffs", async () => {
      const officeId = firstOfficeId();

      const clients = PaginatedOfficeClientsResponseSchema.parse(
        await api.office.clients.list(officeId)
      );
      expect(clients.items.length).toBeGreaterThan(0);

      const createdClient = OfficeClientDtoSchema.parse(
        await api.office.clients.create(officeId, {
          name: "Meghna Maritime Corp",
          fields: {
            email: "ops@meghna.test",
            address: "Chittagong Port",
            phone: "+8801700000000",
          },
        })
      );
      expect(createdClient.lifecycleStatus).toBe("active");

      const updatedClient = OfficeClientDtoSchema.parse(
        await api.office.clients.update(officeId, createdClient.id, {
          name: "Meghna Maritime Ltd",
        })
      );
      expect(updatedClient.name).toBe("Meghna Maritime Ltd");

      const archivedClient = OfficeClientDtoSchema.parse(
        await api.office.clients.archive(officeId, createdClient.id, { archived: true })
      );
      expect(archivedClient.lifecycleStatus).toBe("archived");

      const staffs = PaginatedOfficeStaffsResponseSchema.parse(
        await api.office.staffs.list(officeId)
      );
      expect(staffs.items.length).toBeGreaterThanOrEqual(2);

      const updatedStaff = OfficeStaffDtoSchema.parse(
        await api.office.staffs.update(officeId, staffs.items[0].id, {
          staffStatus: "on_leave",
        })
      );
      expect(updatedStaff.staffStatus).toBe("on_leave");
    });
  });

  describe("error cases", () => {
    it("returns 422 for missing/unknown configured fields, 409 on archived client edit, and 404 cross-office", async () => {
      const officeA = firstOfficeId();
      const officeB = secondOfficeId();

      const missingRequired = await rawRequest(`/offices/${officeA}/clients`, {
        method: "POST",
        body: {
          name: "Incomplete Client",
          fields: {},
        },
      });
      expect(missingRequired.status).toBe(422);
      const err422 = ApiErrorSchema.parse(missingRequired.body);
      expect(err422.error.code).toBe("VALIDATION_ERROR");
      expect(err422.error.details?.some((d) => d.field?.startsWith("fields."))).toBe(true);

      const existing = (await api.office.clients.list(officeA)).items[0];
      await api.office.clients.archive(officeA, existing.id, { archived: true });

      const archivedPatch = await rawRequest(`/offices/${officeA}/clients/${existing.id}`, {
        method: "PATCH",
        body: { name: "Should Fail" },
      });
      expect(archivedPatch.status).toBe(409);
      expect(ApiErrorSchema.parse(archivedPatch.body).error.code).toBe(
        OFFICE_ERROR_CODES.recordArchived
      );

      const crossOfficeStaff = await rawRequest(`/offices/${officeB}/staffs/${existing.id}`, {
        method: "PATCH",
        body: { staffStatus: "on_leave" },
      });
      expect(crossOfficeStaff.status).toBe(404);
      expect(ApiErrorSchema.parse(crossOfficeStaff.body).error.code).toBe(
        OFFICE_ERROR_CODES.staffNotFound
      );
    });
  });
});
