import { HttpResponse, http } from "msw";
import {
  ConfirmImageRequestSchema,
  CreateImageUploadRequestSchema,
  ReorderImagesRequestSchema,
  UpdateImageRequestSchema,
  UuidV7Schema,
  type ProductDetailDto,
  type ProductImageDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import {
  contentTypeOfKey,
  imageStorageKey,
  imagesConfigured,
  isAcceptableUpload,
  isBelowImageLimit,
  keyPrefix,
  MOCK_STORAGE_SEGMENT,
  publicImageUrl,
  UPLOAD_URL_TTL_MS,
} from "../commerce-images-state";
import { getCommerceOfficeState, type CommerceOfficeState } from "../commerce-products-state";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

const IMAGES_PATH =
  "*/api/v1/tenants/:tenantId/offices/:officeId/commerce/products/:productId/images";
const STORAGE_PATH = `*/${MOCK_STORAGE_SEGMENT}/*`;

const NOT_CONFIGURED = () =>
  errorResponse(503, "IMAGES_NOT_CONFIGURED", "Image storage is not configured");
const ARCHIVED = () => errorResponse(409, "RECORD_ARCHIVED", "An archived record cannot be changed");
const IMAGE_NOT_FOUND = () => errorResponse(404, "IMAGE_NOT_FOUND", "Image not found on this product");
const VARIANT_NOT_FOUND = () => errorResponse(404, "VARIANT_NOT_FOUND", "Variant not found");

interface Context {
  readonly tenantId: string;
  readonly officeId: string;
  readonly state: CommerceOfficeState;
  readonly product: ProductDetailDto;
  readonly origin: string;
}

/** Storage configured, valid ids, an active product: the checks every image route starts with. */
function resolveProduct(
  params: Record<string, unknown>,
  request: Request
): { ctx: Context } | { response: Response } {
  if (!imagesConfigured()) return { response: NOT_CONFIGURED() };
  const db = getMockDb();
  const resolved = resolveTenantAndOffice(db, params);
  if ("response" in resolved) return resolved;
  const productId = UuidV7Schema.safeParse(params.productId);
  if (!productId.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid product id", [
        { field: "productId", message: "Expected a UUIDv7 product id" },
      ]),
    };
  }
  const officeId = resolved.officeRecord.id;
  const state = getCommerceOfficeState(db, resolved.tenantId, officeId);
  const product = state.products.find((p) => p.id === productId.data);
  if (!product) return { response: errorResponse(404, "PRODUCT_NOT_FOUND", "Product not found") };
  if (product.status === "archived") return { response: ARCHIVED() };
  return {
    ctx: {
      tenantId: resolved.tenantId,
      officeId,
      state,
      product,
      origin: new URL(request.url).origin,
    },
  };
}

/** An image can only point at an active variant of its own product. */
function checkVariant(product: ProductDetailDto, variantId: string): Response | null {
  const variant = product.variants.find((v) => v.id === variantId);
  if (!variant) return VARIANT_NOT_FOUND();
  return variant.status === "archived" ? ARCHIVED() : null;
}

export const commerceProductImageHandlers = [
  http.post(`${IMAGES_PATH}/upload-url`, async ({ params, request }) => {
    const found = resolveProduct(params, request);
    if ("response" in found) return found.response;
    const { ctx } = found;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = CreateImageUploadRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { contentType, bytes, variantId } = parsed.data;
    if (variantId) {
      const problem = checkVariant(ctx.product, variantId);
      if (problem) return problem;
    }
    if (!isBelowImageLimit(ctx.product.images.length)) {
      return errorResponse(409, "IMAGE_LIMIT_REACHED", "A product can have at most 20 images");
    }

    const storageKey = imageStorageKey(ctx.tenantId, ctx.officeId, ctx.product.id, uuidV7(), contentType);
    const expiresAt = Date.now() + UPLOAD_URL_TTL_MS;
    ctx.state.imageObjects.set(storageKey, {
      productId: ctx.product.id,
      contentType,
      bytes,
      expiresAt,
      data: null,
      imageId: null,
    });
    return HttpResponse.json({
      uploadUrl: publicImageUrl(ctx.origin, storageKey),
      storageKey,
      expiresAt: new Date(expiresAt).toISOString(),
    });
  }),

  http.post(IMAGES_PATH, async ({ params, request }) => {
    const found = resolveProduct(params, request);
    if ("response" in found) return found.response;
    const { ctx } = found;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = ConfirmImageRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { storageKey, variantId, alt } = parsed.data;
    const object = ctx.state.imageObjects.get(storageKey);
    const prefix = keyPrefix(ctx.tenantId, ctx.officeId, ctx.product.id);
    const contentType = contentTypeOfKey(storageKey, prefix);
    if (!contentType || !object) {
      return errorResponse(422, "IMAGE_KEY_INVALID", "The storage key was not issued for this product");
    }
    if (!object.data) {
      return errorResponse(422, "IMAGE_NOT_UPLOADED", "Upload the file before confirming it");
    }
    if (object.contentType !== contentType || !isAcceptableUpload(object)) {
      return errorResponse(422, "IMAGE_MISMATCH", "The uploaded file has the wrong type or size");
    }
    if (variantId) {
      const problem = checkVariant(ctx.product, variantId);
      if (problem) return problem;
    }
    if (object.imageId) {
      return errorResponse(409, "IMAGE_ALREADY_ADDED", "This upload has already been confirmed");
    }
    if (!isBelowImageLimit(ctx.product.images.length)) {
      return errorResponse(409, "IMAGE_LIMIT_REACHED", "A product can have at most 20 images");
    }

    const image: ProductImageDto = {
      id: uuidV7(),
      url: publicImageUrl(ctx.origin, storageKey),
      variantId: variantId ?? null,
      alt: alt ?? null,
      position: Math.max(-1, ...ctx.product.images.map((i) => i.position)) + 1,
    };
    object.imageId = image.id;
    ctx.product.images.push(image);
    notifyMockDbChanged();
    return HttpResponse.json(image, { status: 201 });
  }),

  // Ahead of `/:imageId`, which would otherwise take `order` as an id.
  http.patch(`${IMAGES_PATH}/order`, async ({ params, request }) => {
    const found = resolveProduct(params, request);
    if ("response" in found) return found.response;
    const { product } = found.ctx;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = ReorderImagesRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { imageIds } = parsed.data;
    const byId = new Map(product.images.map((image) => [image.id, image]));
    if (imageIds.length !== byId.size || !imageIds.every((id) => byId.has(id))) {
      return errorResponse(422, "IMAGE_ORDER_INVALID", "List every image of the product exactly once");
    }
    imageIds.forEach((id, position) => {
      byId.get(id)!.position = position;
    });
    notifyMockDbChanged();
    return HttpResponse.json({ items: imageIds.map((id) => byId.get(id)!) });
  }),

  http.patch(`${IMAGES_PATH}/:imageId`, async ({ params, request }) => {
    const found = resolveProduct(params, request);
    if ("response" in found) return found.response;
    const { product } = found.ctx;

    const imageId = UuidV7Schema.safeParse(params.imageId);
    if (!imageId.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid image id", [
        { field: "imageId", message: "Expected a UUIDv7 image id" },
      ]);
    }
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateImageRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const image = product.images.find((i) => i.id === imageId.data);
    if (!image) return IMAGE_NOT_FOUND();
    const { alt, variantId } = parsed.data;
    // Resending the stored variant is not a move, even if that variant is archived by now.
    if (variantId && variantId !== image.variantId) {
      const problem = checkVariant(product, variantId);
      if (problem) return problem;
    }
    if (alt !== undefined) image.alt = alt;
    if (variantId !== undefined) image.variantId = variantId;
    notifyMockDbChanged();
    return HttpResponse.json(image);
  }),

  http.delete(`${IMAGES_PATH}/:imageId`, ({ params, request }) => {
    const found = resolveProduct(params, request);
    if ("response" in found) return found.response;
    const { product, state } = found.ctx;

    const imageId = UuidV7Schema.safeParse(params.imageId);
    if (!imageId.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid image id", [
        { field: "imageId", message: "Expected a UUIDv7 image id" },
      ]);
    }
    const index = product.images.findIndex((i) => i.id === imageId.data);
    if (index < 0) return IMAGE_NOT_FOUND();
    product.images.splice(index, 1);
    for (const [key, object] of state.imageObjects) {
      if (object.imageId === imageId.data) state.imageObjects.delete(key);
    }
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),

  // The "R2" side: not part of `/api/v1`. PUT stores the file, GET serves it as the public URL.
  http.put(STORAGE_PATH, async ({ request }) => {
    const found = findObject(request);
    if (!found) return new HttpResponse("Not found", { status: 404 });
    const { object } = found;
    const sameType = request.headers.get("content-type") === object.contentType;
    const data = await request.arrayBuffer();
    // R2 rejects a signed URL that is expired or used with another type or size.
    if (Date.now() > object.expiresAt || !sameType || data.byteLength !== object.bytes) {
      return new HttpResponse("Forbidden", { status: 403 });
    }
    object.data = data;
    return new HttpResponse(null, { status: 200 });
  }),

  http.get(STORAGE_PATH, ({ request }) => {
    const found = findObject(request);
    if (!found?.object.data || !found.object.imageId) {
      return new HttpResponse("Not found", { status: 404 });
    }
    return new HttpResponse(found.object.data, {
      headers: { "content-type": found.object.contentType },
    });
  }),
];

function findObject(request: Request) {
  const key = decodeURIComponent(new URL(request.url).pathname.slice(`/${MOCK_STORAGE_SEGMENT}/`.length));
  const [, tenantId, , officeId] = key.split("/");
  if (!tenantId || !officeId) return null;
  // Never create commerce state for ids that are not an office of that tenant.
  const known = getMockDb().getOfficesByTenant(tenantId).some((office) => office.id === officeId);
  if (!known) return null;
  const state = getCommerceOfficeState(getMockDb(), tenantId, officeId);
  const object = state.imageObjects.get(key);
  return object ? { object } : null;
}
