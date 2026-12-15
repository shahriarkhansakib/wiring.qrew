import { HttpResponse, http } from "msw";
import {
  CreateProductRequestSchema,
  CreateVariantRequestSchema,
  ListFieldDefinitionsQuerySchema,
  ListProductsQuerySchema,
  UpdateProductRequestSchema,
  UpdateVariantRequestSchema,
  UuidV7Schema,
  type ProductDetailDto,
  type ProductVariantDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import {
  allOfficeSkus, findVariantInState, getCommerceOfficeState, optionComboKey,
  stripProductVariants, validateCreateProductVariants, validateCustomFieldValues, validateVariantOptions,
} from "../commerce-products-state";
import { presentProduct } from "../commerce-images-state";
import { recordOpeningStockMovements } from "../commerce-stock-state";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

const OFFICE_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";
const FIELDS_PATH = `${OFFICE_BASE}/field-definitions`;
const PRODUCTS_PATH = `${OFFICE_BASE}/commerce/products`;
const PRODUCT_PATH = `${OFFICE_BASE}/commerce/products/:productId`;
const PRODUCT_ARCHIVE_PATH = `${OFFICE_BASE}/commerce/products/:productId/archive`;
const PRODUCT_VARIANTS_PATH = `${OFFICE_BASE}/commerce/products/:productId/variants`;
const VARIANT_PATH = `${OFFICE_BASE}/commerce/variants/:variantId`;
const VARIANT_ARCHIVE_PATH = `${OFFICE_BASE}/commerce/variants/:variantId/archive`;

function parseId(raw: unknown, field: "productId" | "variantId", label: string) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", `Invalid ${label}`, [
        { field, message: `Expected a UUIDv7 ${label}` },
      ]),
    };
  }
  return { id: parsed.data };
}

export const commerceProductHandlers = [
  http.get(FIELDS_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListFieldDefinitionsQuerySchema.safeParse({
      entity: url.searchParams.get("entity") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    if (currentMockControls().empty) {
      return HttpResponse.json([]);
    }

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const items = state.fieldDefinitions
      .filter(
        (d) =>
          d.retiredAt === null &&
          (!parsedQuery.data.entity || d.entity === parsedQuery.data.entity)
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return HttpResponse.json(items);
  }),

  http.get(PRODUCTS_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListProductsQuerySchema.safeParse({
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { page, pageSize, search, status } = parsedQuery.data;
    if (currentMockControls().empty) {
      return HttpResponse.json({
        items: [],
        meta: { page, pageSize, totalItems: 0, totalPages: 0 },
      });
    }

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const q = search?.trim().toLowerCase() ?? "";
    const filtered = state.products.filter((product) => {
      if (product.status !== status) return false;
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });

    const totalItems = filtered.length;
    const totalPages = Math.ceil(totalItems / pageSize);
    const start = (page - 1) * pageSize;
    const items = filtered.slice(start, start + pageSize).map(stripProductVariants);

    return HttpResponse.json({
      items,
      meta: { page, pageSize, totalItems, totalPages },
    });
  }),

  http.get(PRODUCT_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseId(params.productId, "productId", "product id");
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const product = state.products.find((p) => p.id === idRes.id);
    if (!product) return errorResponse(404, "PRODUCT_NOT_FOUND", "Product not found");

    return HttpResponse.json(presentProduct(product));
  }),

  http.post(PRODUCTS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateProductRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const { name, optionNames, fields, variants } = parsedBody.data;
    const { validationDetails, duplicateSkuDetails } = validateCreateProductVariants(
      state,
      optionNames,
      fields,
      variants
    );

    if (validationDetails.length > 0) {
      return errorResponse(422, "VALIDATION_ERROR", validationDetails[0]!.message, validationDetails);
    }
    if (duplicateSkuDetails.length > 0) {
      return errorResponse(409, "DUPLICATE_SKU", duplicateSkuDetails[0]!.message, duplicateSkuDetails);
    }

    const now = new Date().toISOString();
    const productId = uuidV7();
    const created: ProductDetailDto = {
      id: productId,
      tenantId: resolved.tenantId,
      officeId: resolved.officeRecord.id,
      name,
      optionNames: [...optionNames],
      imageKeys: [],
      images: [],
      fields: { ...fields },
      status: "active",
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      variants: variants.map((v) => ({
        id: uuidV7(), productId, sku: v.sku.trim(), options: { ...v.options },
        priceMinor: v.priceMinor, stockOnHand: v.initialStock, lowStockThreshold: v.lowStockThreshold,
        fields: { ...v.fields }, status: "active", archivedAt: null, createdAt: now, updatedAt: now,
      })),
    };

    state.products.unshift(created);
    recordOpeningStockMovements(state.stockMovements, created.variants);
    notifyMockDbChanged();
    return HttpResponse.json(presentProduct(created), { status: 201 });
  }),

  http.patch(PRODUCT_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseId(params.productId, "productId", "product id");
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const product = state.products.find((p) => p.id === idRes.id);
    if (!product) return errorResponse(404, "PRODUCT_NOT_FOUND", "Product not found");
    if (product.status === "archived") {
      return errorResponse(409, "PRODUCT_ARCHIVED", "Archived products cannot be edited.");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateProductRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.fields) {
      const nextFields = { ...product.fields, ...parsedBody.data.fields };
      const details = validateCustomFieldValues(
        state.fieldDefinitions,
        "product",
        nextFields,
        "fields",
        true
      );
      if (details.length > 0) {
        return errorResponse(422, "VALIDATION_ERROR", details[0]!.message, details);
      }
      product.fields = nextFields;
    }

    if (parsedBody.data.name !== undefined) {
      product.name = parsedBody.data.name;
    }
    product.updatedAt = new Date().toISOString();
    notifyMockDbChanged();
    return HttpResponse.json(presentProduct(product));
  }),

  http.post(PRODUCT_ARCHIVE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseId(params.productId, "productId", "product id");
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const product = state.products.find((p) => p.id === idRes.id);
    if (!product) return errorResponse(404, "PRODUCT_NOT_FOUND", "Product not found");

    const now = new Date().toISOString();
    product.status = "archived";
    product.archivedAt = product.archivedAt ?? now;
    product.updatedAt = now;
    for (const variant of product.variants) {
      variant.status = "archived";
      variant.archivedAt = variant.archivedAt ?? now;
      variant.updatedAt = now;
    }

    notifyMockDbChanged();
    return HttpResponse.json(presentProduct(product));
  }),

  http.post(PRODUCT_VARIANTS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseId(params.productId, "productId", "product id");
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const product = state.products.find((p) => p.id === idRes.id);
    if (!product) return errorResponse(404, "PRODUCT_NOT_FOUND", "Product not found");
    if (product.status === "archived") {
      return errorResponse(409, "PRODUCT_ARCHIVED", "Cannot add variants to an archived product.");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateVariantRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const v = parsedBody.data;
    const validationDetails = [
      ...validateVariantOptions(product.optionNames, v.options, "options"),
      ...validateCustomFieldValues(state.fieldDefinitions, "variant", v.fields, "fields", true),
    ];
    const combo = optionComboKey(product.optionNames, v.options);
    if (product.variants.some((existing) => optionComboKey(product.optionNames, existing.options) === combo)) {
      validationDetails.push({
        field: "options",
        message: "A variant with these options already exists on this product",
      });
    }
    if (validationDetails.length > 0) {
      return errorResponse(422, "VALIDATION_ERROR", validationDetails[0]!.message, validationDetails);
    }

    const existingSkus = allOfficeSkus(state);
    if (existingSkus.has(v.sku.trim().toLowerCase())) {
      return errorResponse(409, "DUPLICATE_SKU", `SKU "${v.sku}" already exists in this office`, [
        { field: "sku", message: `SKU "${v.sku}" already exists in this office` },
      ]);
    }

    const now = new Date().toISOString();
    const created: ProductVariantDto = {
      id: uuidV7(), productId: product.id, sku: v.sku.trim(), options: { ...v.options },
      priceMinor: v.priceMinor, stockOnHand: v.initialStock, lowStockThreshold: v.lowStockThreshold,
      fields: { ...v.fields }, status: "active", archivedAt: null, createdAt: now, updatedAt: now,
    };

    product.variants.push(created);
    product.updatedAt = now;
    recordOpeningStockMovements(state.stockMovements, [created]);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch(VARIANT_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseId(params.variantId, "variantId", "variant id");
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const found = findVariantInState(state, idRes.id);
    if (!found) return errorResponse(404, "VARIANT_NOT_FOUND", "Variant not found");
    if (found.variant.status === "archived" || found.product.status === "archived") {
      return errorResponse(409, "VARIANT_ARCHIVED", "Archived variants cannot be edited.");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateVariantRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.sku !== undefined) {
      const existingSkus = allOfficeSkus(state, found.variant.id);
      if (existingSkus.has(parsedBody.data.sku.trim().toLowerCase())) {
        return errorResponse(
          409,
          "DUPLICATE_SKU",
          `SKU "${parsedBody.data.sku}" already exists in this office`,
          [{ field: "sku", message: `SKU "${parsedBody.data.sku}" already exists in this office` }]
        );
      }
    }

    if (parsedBody.data.fields) {
      const nextFields = { ...found.variant.fields, ...parsedBody.data.fields };
      const details = validateCustomFieldValues(
        state.fieldDefinitions,
        "variant",
        nextFields,
        "fields",
        true
      );
      if (details.length > 0) {
        return errorResponse(422, "VALIDATION_ERROR", details[0]!.message, details);
      }
      found.variant.fields = nextFields;
    }

    if (parsedBody.data.sku !== undefined) found.variant.sku = parsedBody.data.sku.trim();
    if (parsedBody.data.priceMinor !== undefined) found.variant.priceMinor = parsedBody.data.priceMinor;
    if (parsedBody.data.lowStockThreshold !== undefined) {
      found.variant.lowStockThreshold = parsedBody.data.lowStockThreshold;
    }
    const now = new Date().toISOString();
    found.variant.updatedAt = now;
    found.product.updatedAt = now;
    notifyMockDbChanged();
    return HttpResponse.json(found.variant);
  }),

  http.post(VARIANT_ARCHIVE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const idRes = parseId(params.variantId, "variantId", "variant id");
    if ("response" in idRes) return idRes.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const found = findVariantInState(state, idRes.id);
    if (!found) return errorResponse(404, "VARIANT_NOT_FOUND", "Variant not found");

    const now = new Date().toISOString();
    found.variant.status = "archived";
    found.variant.archivedAt = found.variant.archivedAt ?? now;
    found.variant.updatedAt = now;
    found.product.updatedAt = now;
    notifyMockDbChanged();
    return HttpResponse.json(found.variant);
  }),
];
