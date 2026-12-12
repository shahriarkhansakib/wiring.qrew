import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  CustomerDetailDtoSchema,
  CustomerListDtoSchema,
  FieldDefinitionDtoSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstTenantAndOffice(): { tenantId: string; officeId: string } {
  const store = getStore();
  for (const tenant of store.getTenants()) {
    const office = store.getOfficesByTenant(tenant.id)[0];
    if (office) return { tenantId: tenant.id, officeId: office.id };
  }
  throw new Error("Expected at least one seeded tenant and office");
}

function twoOffices(): {
  tenantId: string;
  officeA: string;
  officeB: string;
} {
  const store = getStore();
  for (const tenant of store.getTenants()) {
    const offices = store.getOfficesByTenant(tenant.id);
    if (offices.length >= 2) {
      return { tenantId: tenant.id, officeA: offices[0]!.id, officeB: offices[1]!.id };
    }
  }
  throw new Error("Expected a tenant with at least two seeded offices");
}

describe("Commerce Customers MSW contract", () => {
  describe("happy paths", () => {
    it("creates a customer with a custom district, finds them by phone, reads detail, updates, and archives", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const customerFields = FieldDefinitionDtoSchema.array().parse(
        await api.commerce.listFieldDefinitions(tenantId, officeId, "customer")
      );
      expect(customerFields.some((f) => f.key === "district")).toBe(true);

      const created = CustomerDetailDtoSchema.parse(
        await api.commerce.createCustomer(tenantId, officeId, {
          name: "Tariq Mahmud",
          phone: "+880 1711-998877",
          email: "tariq@example.com",
          fields: { district: "Dhaka" },
        })
      );

      expect(created.phone).toBe("+8801711998877");
      expect(created.fields.district).toBe("Dhaka");
      expect(created.orderCount).toBe(0);
      expect(created.totalSpentMinor).toBe(0);

      const found = CustomerListDtoSchema.parse(
        await api.commerce.listCustomers(tenantId, officeId, {
          search: "01711-998877",
          status: "active",
        })
      );
      expect(found.items.some((c) => c.id === created.id)).toBe(true);

      const detail = CustomerDetailDtoSchema.parse(
        await api.commerce.getCustomer(tenantId, officeId, created.id)
      );
      expect(detail.id).toBe(created.id);

      const updated = CustomerDetailDtoSchema.parse(
        await api.commerce.updateCustomer(tenantId, officeId, created.id, {
          fields: { district: "Sylhet" },
        })
      );
      expect(updated.fields.district).toBe("Sylhet");

      const archived = CustomerDetailDtoSchema.parse(
        await api.commerce.archiveCustomer(tenantId, officeId, created.id)
      );
      expect(archived.status).toBe("archived");
      expect(archived.archivedAt).not.toBeNull();

      // Archiving again is idempotent
      const archivedAgain = CustomerDetailDtoSchema.parse(
        await api.commerce.archiveCustomer(tenantId, officeId, created.id)
      );
      expect(archivedAgain.status).toBe("archived");
    });
  });

  describe("edge cases", () => {
    it("allows multiple customers without phone or email, clears phone on update, and reuses archived phone", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const first = CustomerDetailDtoSchema.parse(
        await api.commerce.createCustomer(tenantId, officeId, {
          name: "Walk-in One",
          phone: null,
          email: null,
          fields: {},
        })
      );
      const second = CustomerDetailDtoSchema.parse(
        await api.commerce.createCustomer(tenantId, officeId, {
          name: "Walk-in Two",
          phone: null,
          email: null,
          fields: {},
        })
      );
      expect(first.phone).toBeNull();
      expect(second.phone).toBeNull();

      const withPhone = CustomerDetailDtoSchema.parse(
        await api.commerce.createCustomer(tenantId, officeId, {
          name: "Reusable Phone Owner",
          phone: "+8801812000111",
          email: null,
          fields: {},
        })
      );
      await api.commerce.archiveCustomer(tenantId, officeId, withPhone.id);

      const reused = CustomerDetailDtoSchema.parse(
        await api.commerce.createCustomer(tenantId, officeId, {
          name: "New Phone Owner",
          phone: "+8801812000111",
          email: null,
          fields: {},
        })
      );
      expect(reused.phone).toBe("+8801812000111");

      const cleared = CustomerDetailDtoSchema.parse(
        await api.commerce.updateCustomer(tenantId, officeId, reused.id, { phone: null })
      );
      expect(cleared.phone).toBeNull();

      const page1 = CustomerListDtoSchema.parse(
        await api.commerce.listCustomers(tenantId, officeId, { page: 1, pageSize: 2, status: "active" })
      );
      expect(page1.items.length).toBeLessThanOrEqual(2);
      expect(page1.meta.pageSize).toBe(2);
    });
  });

  describe("error cases", () => {
    it("returns 409 CUSTOMER_PHONE_TAKEN with field=phone on duplicate active phone", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      await api.commerce.createCustomer(tenantId, officeId, {
        name: "First Owner",
        phone: "+8801712345678",
        email: null,
        fields: {},
      });

      const res = await rawRequest(`/tenants/${tenantId}/offices/${officeId}/commerce/customers`, {
        method: "POST",
        body: {
          name: "Duplicate Owner",
          phone: "+880 1712-345678",
          email: null,
          fields: {},
        },
      });
      expect(res.status).toBe(409);
      const parsed = ApiErrorSchema.parse(res.body);
      expect(parsed.error.code).toBe("CUSTOMER_PHONE_TAKEN");
      expect(parsed.error.details?.[0]?.field).toBe("phone");
    });

    it("returns 422 VALIDATION_ERROR on unknown custom field", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const res = await rawRequest(`/tenants/${tenantId}/offices/${officeId}/commerce/customers`, {
        method: "POST",
        body: {
          name: "Bad Field Customer",
          phone: null,
          email: null,
          fields: { unknown_field: "Dhaka" },
        },
      });
      expect(res.status).toBe(422);
      const parsed = ApiErrorSchema.parse(res.body);
      expect(parsed.error.code).toBe("VALIDATION_ERROR");
      expect(parsed.error.details?.[0]?.field).toBe("fields.unknown_field");
    });

    it("returns 409 RECORD_ARCHIVED when editing an archived customer and isolates offices", async () => {
      const { tenantId, officeA, officeB } = twoOffices();
      const created = await api.commerce.createCustomer(tenantId, officeA, {
        name: "Office A Customer",
        phone: null,
        email: null,
        fields: {},
      });

      // Cross-office isolation: cannot read officeA customer from officeB
      await expect(api.commerce.getCustomer(tenantId, officeB, created.id)).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.status === 404 && err.code === "CUSTOMER_NOT_FOUND"
      );

      await api.commerce.archiveCustomer(tenantId, officeA, created.id);
      await expect(
        api.commerce.updateCustomer(tenantId, officeA, created.id, { name: "Updated" })
      ).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.status === 409 && err.code === "RECORD_ARCHIVED"
      );
    });
  });
});
