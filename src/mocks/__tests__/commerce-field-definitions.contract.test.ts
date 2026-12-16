import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import { ApiErrorSchema, FieldDefinitionDtoSchema } from "@/contracts";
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

describe("Commerce Field Definitions MSW contract", () => {
  describe("happy paths", () => {
    it("lists active field definitions filtered by entity", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const productFields = FieldDefinitionDtoSchema.array().parse(
        await api.commerce.listFieldDefinitions(tenantId, officeId, "product")
      );
      const variantFields = FieldDefinitionDtoSchema.array().parse(
        await api.commerce.listFieldDefinitions(tenantId, officeId, "variant")
      );
      const customerFields = FieldDefinitionDtoSchema.array().parse(
        await api.commerce.listFieldDefinitions(tenantId, officeId, "customer")
      );

      expect(productFields.length).toBeGreaterThan(0);
      expect(productFields.every((f) => f.entity === "product" && f.retiredAt === null)).toBe(true);
      expect(variantFields.every((f) => f.entity === "variant" && f.retiredAt === null)).toBe(true);
      expect(customerFields.every((f) => f.entity === "customer" && f.retiredAt === null)).toBe(true);
    });

    it("creates a select field, updates label/options/sortOrder, and retires it", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const created = FieldDefinitionDtoSchema.parse(
        await api.commerce.createFieldDefinition(tenantId, officeId, {
          entity: "product",
          key: "fabric",
          label: "Fabric",
          type: "select",
          required: true,
          options: ["Cotton", "Linen", "Silk"],
          sortOrder: 30,
        })
      );
      expect(created.key).toBe("fabric");
      expect(created.options).toEqual(["Cotton", "Linen", "Silk"]);
      expect(created.retiredAt).toBeNull();

      const updated = FieldDefinitionDtoSchema.parse(
        await api.commerce.updateFieldDefinition(tenantId, officeId, created.id, {
          label: "Primary Fabric",
          required: false,
          options: ["Cotton", "Linen", "Silk", "Wool"],
          sortOrder: 5,
        })
      );
      expect(updated.label).toBe("Primary Fabric");
      expect(updated.required).toBe(false);
      expect(updated.options).toEqual(["Cotton", "Linen", "Silk", "Wool"]);
      expect(updated.sortOrder).toBe(5);

      const retired = FieldDefinitionDtoSchema.parse(
        await api.commerce.retireFieldDefinition(tenantId, officeId, created.id)
      );
      expect(retired.retiredAt).not.toBeNull();

      const activeAfterRetire = await api.commerce.listFieldDefinitions(tenantId, officeId, "product");
      expect(activeAfterRetire.some((f) => f.id === created.id)).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("allows re-adding a previously retired key on the same entity", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const first = await api.commerce.createFieldDefinition(tenantId, officeId, {
        entity: "variant",
        key: "finish_code",
        label: "Finish Code",
        type: "text",
        required: false,
        sortOrder: 10,
      });
      await api.commerce.retireFieldDefinition(tenantId, officeId, first.id);

      const readded = FieldDefinitionDtoSchema.parse(
        await api.commerce.createFieldDefinition(tenantId, officeId, {
          entity: "variant",
          key: "finish_code",
          label: "Finish Grade",
          type: "select",
          required: true,
          options: ["Matte", "Gloss"],
          sortOrder: 20,
        })
      );
      expect(readded.id).not.toBe(first.id);
      expect(readded.retiredAt).toBeNull();

      const active = await api.commerce.listFieldDefinitions(tenantId, officeId, "variant");
      expect(active.some((f) => f.id === readded.id)).toBe(true);
    });

    it("allows the same key on different entities", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const onProduct = await api.commerce.createFieldDefinition(tenantId, officeId, {
        entity: "product",
        key: "season_tag",
        label: "Season",
        type: "text",
        required: false,
        sortOrder: 40,
      });
      const onCustomer = await api.commerce.createFieldDefinition(tenantId, officeId, {
        entity: "customer",
        key: "season_tag",
        label: "Preferred Season",
        type: "text",
        required: false,
        sortOrder: 40,
      });
      expect(onProduct.id).not.toBe(onCustomer.id);
    });
  });

  describe("error cases", () => {
    it("returns 409 DUPLICATE_KEY with details[field=key] when creating a duplicate active key", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      await api.commerce.createFieldDefinition(tenantId, officeId, {
        entity: "product",
        key: "care_level",
        label: "Care Level",
        type: "text",
        required: false,
        sortOrder: 10,
      });

      await expect(
        api.commerce.createFieldDefinition(tenantId, officeId, {
          entity: "product",
          key: "care_level",
          label: "Duplicate Care Level",
          type: "text",
          required: false,
          sortOrder: 20,
        })
      ).rejects.toSatisfy((err: unknown) => {
        if (!isApiError(err)) return false;
        expect(err.status).toBe(409);
        expect(err.code).toBe("DUPLICATE_KEY");
        expect(err.details?.some((d) => d.field === "key")).toBe(true);
        return true;
      });
    });

    it("returns 422 VALIDATION_ERROR for invalid options or immutable PATCH properties", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const missingOptions = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/field-definitions`,
        {
          method: "POST",
          body: {
            entity: "product",
            key: "empty_select",
            label: "Empty Select",
            type: "select",
            required: false,
            options: [],
            sortOrder: 10,
          },
        }
      );
      expect(missingOptions.status).toBe(422);
      const missingOptionsBody = ApiErrorSchema.parse(missingOptions.body);
      expect(missingOptionsBody.error.code).toBe("VALIDATION_ERROR");

      const created = await api.commerce.createFieldDefinition(tenantId, officeId, {
        entity: "customer",
        key: "loyalty_tier",
        label: "Loyalty Tier",
        type: "text",
        required: false,
        sortOrder: 10,
      });

      const immutablePatch = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/field-definitions/${created.id}`,
        { method: "PATCH", body: { type: "number", label: "Changed" } }
      );
      expect(immutablePatch.status).toBe(422);
      ApiErrorSchema.parse(immutablePatch.body);
    });

    it("returns 404 for unknown fieldId, 422 for malformed fieldId, and 409 when updating a retired field", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const malformed = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/field-definitions/not-a-uuid/retire`,
        { method: "POST" }
      );
      expect(malformed.status).toBe(422);

      const unknown = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/field-definitions/019a0000-0000-7000-8000-000000000999/retire`,
        { method: "POST" }
      );
      expect(unknown.status).toBe(404);
      const unknownBody = ApiErrorSchema.parse(unknown.body);
      expect(unknownBody.error.code).toBe("FIELD_DEFINITION_NOT_FOUND");

      const created = await api.commerce.createFieldDefinition(tenantId, officeId, {
        entity: "product",
        key: "temp_attr",
        label: "Temp Attr",
        type: "text",
        required: false,
        sortOrder: 50,
      });
      await api.commerce.retireFieldDefinition(tenantId, officeId, created.id);

      const patchRetired = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/field-definitions/${created.id}`,
        { method: "PATCH", body: { label: "Cannot Edit" } }
      );
      expect(patchRetired.status).toBe(409);
      const retiredBody = ApiErrorSchema.parse(patchRetired.body);
      expect(retiredBody.error.code).toBe("FIELD_DEFINITION_RETIRED");
    });
  });
});
