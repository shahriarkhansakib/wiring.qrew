import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  FieldDefinitionDtoSchema,
  ProductDetailDtoSchema,
  ProductListDtoSchema,
  ProductVariantDtoSchema,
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

describe("Commerce Products & Custom Fields MSW contract", () => {
  describe("happy paths", () => {
    it("lists active field definitions filtered by entity", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const productFields = FieldDefinitionDtoSchema.array().parse(
        await api.commerce.listFieldDefinitions(tenantId, officeId, "product")
      );
      const variantFields = FieldDefinitionDtoSchema.array().parse(
        await api.commerce.listFieldDefinitions(tenantId, officeId, "variant")
      );

      expect(productFields.length).toBeGreaterThan(0);
      expect(productFields.every((f) => f.entity === "product")).toBe(true);
      expect(variantFields.every((f) => f.entity === "variant")).toBe(true);
    });

    it("creates a product with 2 options x 3 values (6 variants) in one save, edits variant price, and archives", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const sizes = ["S", "M", "L"];
      const colors = ["Red", "Blue", "Green"];
      const variants = sizes.flatMap((size) =>
        colors.map((color) => ({
          sku: `POLO-${size}-${color.slice(0, 3).toUpperCase()}`,
          options: { Size: size, Color: color },
          priceMinor: 3200,
          initialStock: 10,
          lowStockThreshold: 3,
          fields: {},
        }))
      );

      const created = ProductDetailDtoSchema.parse(
        await api.commerce.createProduct(tenantId, officeId, {
          name: "Pique Polo",
          optionNames: ["Size", "Color"],
          fields: { brand: "Qrew Sport", material: "Cotton" },
          variants,
        })
      );

      expect(created.variants).toHaveLength(9);
      expect(created.optionNames).toEqual(["Size", "Color"]);

      const firstVariant = created.variants[0]!;
      const updatedVariant = ProductVariantDtoSchema.parse(
        await api.commerce.updateVariant(tenantId, officeId, firstVariant.id, {
          priceMinor: 3500,
        })
      );
      expect(updatedVariant.priceMinor).toBe(3500);

      const listed = ProductListDtoSchema.parse(
        await api.commerce.listProducts(tenantId, officeId, { search: "POLO-S-RED", status: "active" })
      );
      expect(listed.items.some((p) => p.id === created.id)).toBe(true);

      const archived = ProductDetailDtoSchema.parse(
        await api.commerce.archiveProduct(tenantId, officeId, created.id)
      );
      expect(archived.status).toBe("archived");
      expect(archived.variants.every((v) => v.status === "archived")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("creates a product without options (single default variant) and empty custom fields", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const created = ProductDetailDtoSchema.parse(
        await api.commerce.createProduct(tenantId, officeId, {
          name: "Canvas Tote",
          optionNames: [],
          fields: {},
          variants: [
            {
              sku: "TOTE-001",
              options: {},
              priceMinor: 1500,
              initialStock: 0,
              lowStockThreshold: 0,
              fields: {},
            },
          ],
        })
      );

      expect(created.optionNames).toEqual([]);
      expect(created.variants).toHaveLength(1);
      expect(created.variants[0]?.options).toEqual({});
    });
  });

  describe("error cases", () => {
    it("returns 409 DUPLICATE_SKU with variant field path on duplicate SKU", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const res = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/products`,
        {
          method: "POST",
          body: {
            name: "Duplicate SKU Item",
            optionNames: [],
            fields: {},
            variants: [
              {
                sku: "TEE-S-BLK",
                options: {},
                priceMinor: 1000,
                initialStock: 0,
                lowStockThreshold: 0,
                fields: {},
              },
            ],
          },
        }
      );

      expect(res.status).toBe(409);
      const err = ApiErrorSchema.parse(res.body);
      expect(err.error.code).toBe("DUPLICATE_SKU");
      expect(err.error.details?.[0]?.field).toBe("variants.0.sku");
    });

    it("returns 422 VALIDATION_ERROR on unknown custom field or mismatched variant options", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const badFieldRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/products`,
        {
          method: "POST",
          body: {
            name: "Bad Field Product",
            optionNames: [],
            fields: { nonexistent_field: "abc" },
            variants: [
              {
                sku: "BAD-FLD-01",
                options: {},
                priceMinor: 1000,
                initialStock: 0,
                lowStockThreshold: 0,
                fields: {},
              },
            ],
          },
        }
      );
      expect(badFieldRes.status).toBe(422);
      const badFieldErr = ApiErrorSchema.parse(badFieldRes.body);
      expect(badFieldErr.error.details?.[0]?.field).toBe("fields.nonexistent_field");

      const badOptRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/products`,
        {
          method: "POST",
          body: {
            name: "Bad Option Product",
            optionNames: ["Size"],
            fields: {},
            variants: [
              {
                sku: "BAD-OPT-01",
                options: { WrongKey: "M" },
                priceMinor: 1000,
                initialStock: 0,
                lowStockThreshold: 0,
                fields: {},
              },
            ],
          },
        }
      );
      expect(badOptRes.status).toBe(422);
      ApiErrorSchema.parse(badOptRes.body);
    });

    it("returns 409 when updating an archived product", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const created = await api.commerce.createProduct(tenantId, officeId, {
        name: "Will Archive",
        optionNames: [],
        fields: {},
        variants: [
          {
            sku: "ARCH-01",
            options: {},
            priceMinor: 500,
            initialStock: 0,
            lowStockThreshold: 0,
            fields: {},
          },
        ],
      });
      await api.commerce.archiveProduct(tenantId, officeId, created.id);

      await expect(
        api.commerce.updateProduct(tenantId, officeId, created.id, { name: "New Name" })
      ).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.status === 409 && err.code === "PRODUCT_ARCHIVED"
      );
    });
  });
});
