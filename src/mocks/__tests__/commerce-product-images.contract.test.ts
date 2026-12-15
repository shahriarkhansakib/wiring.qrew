import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  ImageUploadDtoSchema,
  MAX_PRODUCT_IMAGES,
  ProductDetailDtoSchema,
  ProductImageDtoSchema,
  ProductImageListDtoSchema,
  ProductListDtoSchema,
  type ProductDetailDto,
} from "@/contracts";
import { setMockControls } from "../inject";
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

async function firstProduct(): Promise<{ tenantId: string; officeId: string; product: ProductDetailDto }> {
  const { tenantId, officeId } = firstTenantAndOffice();
  const list = ProductListDtoSchema.parse(await api.commerce.listProducts(tenantId, officeId, {}));
  const detail = ProductDetailDtoSchema.parse(
    await api.commerce.getProduct(tenantId, officeId, list.items[0]!.id)
  );
  return { tenantId, officeId, product: detail };
}

function jpeg(bytes = 2048): File {
  return new File([new Uint8Array(bytes)], "photo.jpg", { type: "image/jpeg" });
}

/** upload-url, PUT, confirm: the whole sequence for one file. */
async function addImage(
  ids: { tenantId: string; officeId: string },
  productId: string,
  file: File,
  extra: { variantId?: string; alt?: string } = {}
) {
  const upload = ImageUploadDtoSchema.parse(
    await api.commerce.requestImageUpload(ids.tenantId, ids.officeId, productId, {
      contentType: file.type as "image/jpeg",
      bytes: file.size,
      ...(extra.variantId ? { variantId: extra.variantId } : {}),
    })
  );
  await api.commerce.putImageFile(upload.uploadUrl, file);
  return ProductImageDtoSchema.parse(
    await api.commerce.confirmImage(ids.tenantId, ids.officeId, productId, {
      storageKey: upload.storageKey,
      ...extra,
    })
  );
}

async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (isApiError(error)) return error;
    throw error;
  }
  throw new Error("Expected the request to fail");
}

describe("Commerce product images MSW contract", () => {
  describe("happy paths", () => {
    it("uploads three images, reorders, sets a variant, deletes one and keeps the result", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      const ids = { tenantId, officeId };
      const [a, b, c] = [
        await addImage(ids, product.id, jpeg(), { alt: "Front" }),
        await addImage(ids, product.id, jpeg()),
        await addImage(ids, product.id, jpeg()),
      ];
      expect([a.position, b.position, c.position]).toEqual([0, 1, 2]);
      expect(a.alt).toBe("Front");

      const order = ProductImageListDtoSchema.parse(
        await api.commerce.reorderImages(tenantId, officeId, product.id, {
          imageIds: [c.id, a.id, b.id],
        })
      );
      expect(order.items.map((image) => image.id)).toEqual([c.id, a.id, b.id]);

      const variantId = product.variants[0]!.id;
      const moved = ProductImageDtoSchema.parse(
        await api.commerce.updateImage(tenantId, officeId, product.id, b.id, { variantId, alt: "Side" })
      );
      expect(moved).toMatchObject({ variantId, alt: "Side" });

      await api.commerce.deleteImage(tenantId, officeId, product.id, a.id);

      const reloaded = ProductDetailDtoSchema.parse(
        await api.commerce.getProduct(tenantId, officeId, product.id)
      );
      expect(reloaded.images.map((image) => image.id)).toEqual([c.id, b.id]);
      const list = ProductListDtoSchema.parse(await api.commerce.listProducts(tenantId, officeId, {}));
      expect(list.items.find((p) => p.id === product.id)?.images).toHaveLength(2);
    });

    it("serves the uploaded file at the image url", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      const image = await addImage({ tenantId, officeId }, product.id, jpeg(64));
      const response = await fetch(image.url);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("image/jpeg");
      expect((await response.arrayBuffer()).byteLength).toBe(64);
    });
  });

  describe("edge cases", () => {
    it("starts a product with no images", async () => {
      const { product } = await firstProduct();
      expect(product.images).toEqual([]);
    });

    it("clears alt text and the variant with null", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      const variantId = product.variants[0]!.id;
      const image = await addImage({ tenantId, officeId }, product.id, jpeg(), {
        variantId,
        alt: "Front",
      });
      const cleared = ProductImageDtoSchema.parse(
        await api.commerce.updateImage(tenantId, officeId, product.id, image.id, {
          alt: null,
          variantId: null,
        })
      );
      expect(cleared).toMatchObject({ alt: null, variantId: null });
    });

    it("stops at the image limit", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      for (let i = 0; i < MAX_PRODUCT_IMAGES; i += 1) {
        await addImage({ tenantId, officeId }, product.id, jpeg(16));
      }
      const error = await errorOf(
        api.commerce.requestImageUpload(tenantId, officeId, product.id, {
          contentType: "image/jpeg",
          bytes: 16,
        })
      );
      expect(error).toMatchObject({ status: 409, code: "IMAGE_LIMIT_REACHED" });
    });
  });

  describe("error cases", () => {
    it("answers 503 IMAGES_NOT_CONFIGURED on every image route and hides existing images", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      await addImage({ tenantId, officeId }, product.id, jpeg());
      setMockControls({ imagesOff: true });

      const error = await errorOf(
        api.commerce.requestImageUpload(tenantId, officeId, product.id, {
          contentType: "image/jpeg",
          bytes: 16,
        })
      );
      expect(error).toMatchObject({ status: 503, code: "IMAGES_NOT_CONFIGURED" });
      const res = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/products/${product.id}/images/order`,
        { method: "PATCH", body: { imageIds: [product.id] } }
      );
      expect(res.status).toBe(503);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("IMAGES_NOT_CONFIGURED");

      const detail = ProductDetailDtoSchema.parse(
        await api.commerce.getProduct(tenantId, officeId, product.id)
      );
      expect(detail.images).toEqual([]);
    });

    it("rejects a wrong type or an oversized file with 422 before issuing a URL", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      const base = `/tenants/${tenantId}/offices/${officeId}/commerce/products/${product.id}/images/upload-url`;
      for (const body of [
        { contentType: "image/gif", bytes: 100 },
        { contentType: "image/jpeg", bytes: 5 * 1024 * 1024 + 1 },
        { contentType: "image/jpeg", bytes: 0 },
      ]) {
        const res = await rawRequest(base, { method: "POST", body });
        expect(res.status).toBe(422);
        expect(ApiErrorSchema.parse(res.body).error.code).toBe("VALIDATION_ERROR");
      }
    });

    it("refuses the PUT of an expired URL, another type or another size (403)", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      const request = (bytes: number) =>
        api.commerce.requestImageUpload(tenantId, officeId, product.id, {
          contentType: "image/jpeg",
          bytes,
        });

      const wrongSize = await request(100);
      expect(await errorOf(api.commerce.putImageFile(wrongSize.uploadUrl, jpeg(200)))).toMatchObject({
        status: 403,
      });
      const wrongType = await request(100);
      const png = new File([new Uint8Array(100)], "a.png", { type: "image/png" });
      expect(await errorOf(api.commerce.putImageFile(wrongType.uploadUrl, png))).toMatchObject({
        status: 403,
      });

      const expired = await request(100);
      const realNow = Date.now;
      Date.now = () => realNow() + 6 * 60 * 1000;
      try {
        expect(await errorOf(api.commerce.putImageFile(expired.uploadUrl, jpeg(100)))).toMatchObject({
          status: 403,
        });
      } finally {
        Date.now = realNow;
      }
    });

    it("rejects a confirm without an upload, with another product's key, and twice", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      const upload = await api.commerce.requestImageUpload(tenantId, officeId, product.id, {
        contentType: "image/jpeg",
        bytes: 100,
      });
      expect(
        await errorOf(api.commerce.confirmImage(tenantId, officeId, product.id, { storageKey: upload.storageKey }))
      ).toMatchObject({ status: 422, code: "IMAGE_NOT_UPLOADED" });
      expect(
        await errorOf(api.commerce.confirmImage(tenantId, officeId, product.id, { storageKey: "tenants/x/y.jpg" }))
      ).toMatchObject({ status: 422, code: "IMAGE_KEY_INVALID" });

      await api.commerce.putImageFile(upload.uploadUrl, jpeg(100));
      await api.commerce.confirmImage(tenantId, officeId, product.id, { storageKey: upload.storageKey });
      expect(
        await errorOf(api.commerce.confirmImage(tenantId, officeId, product.id, { storageKey: upload.storageKey }))
      ).toMatchObject({ status: 409, code: "IMAGE_ALREADY_ADDED" });
    });

    it("rejects a reorder that misses an image, an unknown image and an unknown variant", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      const ids = { tenantId, officeId };
      const a = await addImage(ids, product.id, jpeg(16));
      await addImage(ids, product.id, jpeg(16));
      expect(
        await errorOf(api.commerce.reorderImages(tenantId, officeId, product.id, { imageIds: [a.id] }))
      ).toMatchObject({ status: 422, code: "IMAGE_ORDER_INVALID" });
      const unknown = "01900000-0000-7000-8000-000000000000";
      expect(
        await errorOf(api.commerce.updateImage(tenantId, officeId, product.id, unknown, { alt: "x" }))
      ).toMatchObject({ status: 404, code: "IMAGE_NOT_FOUND" });
      expect(
        await errorOf(api.commerce.deleteImage(tenantId, officeId, product.id, unknown))
      ).toMatchObject({ status: 404, code: "IMAGE_NOT_FOUND" });
      expect(
        await errorOf(
          api.commerce.updateImage(tenantId, officeId, product.id, a.id, { variantId: unknown })
        )
      ).toMatchObject({ status: 404, code: "VARIANT_NOT_FOUND" });
    });

    it("answers 404 for an unknown product and 409 for an archived one", async () => {
      const { tenantId, officeId, product } = await firstProduct();
      expect(
        await errorOf(
          api.commerce.requestImageUpload(tenantId, officeId, "01900000-0000-7000-8000-000000000000", {
            contentType: "image/jpeg",
            bytes: 10,
          })
        )
      ).toMatchObject({ status: 404, code: "PRODUCT_NOT_FOUND" });
      await api.commerce.archiveProduct(tenantId, officeId, product.id);
      expect(
        await errorOf(
          api.commerce.requestImageUpload(tenantId, officeId, product.id, {
            contentType: "image/jpeg",
            bytes: 10,
          })
        )
      ).toMatchObject({ status: 409, code: "RECORD_ARCHIVED" });
    });
  });
});
