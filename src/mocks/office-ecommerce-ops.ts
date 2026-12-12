import { HttpResponse } from "msw";
import {
  OFFICE_ERROR_CODES as CODES,
  validateOfficeConfiguredFields,
  type AdjustEcommerceStockRequest,
  type CreateEcommerceOrderRequest,
  type CreateEcommerceProductRequest,
  type EcommerceOrderDto,
  type EcommerceProductDto,
  type OfficeConfiguredFields,
  type ProductImageDto,
  type UpdateEcommerceProductRequest,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import type { OfficePageId } from "@/lib/office-sections-config";
import { notifyMockDbChanged } from "./db";
import { errorResponse } from "./http";
import {
  applyOrderStatusTransition,
  productAvailableUnits,
} from "./office-ecommerce-state";
import {
  getOfficePageFields,
  newUuidV7,
  nowIso,
  type OfficeMockState,
} from "./office-state";

const ECOM_EXTRA_CORE_KEYS: Readonly<Partial<Record<OfficePageId, ReadonlySet<string>>>> = {
  customers: new Set(["email", "phone", "address"]),
};

export function validateEcommerceFields(
  db: DataStore,
  officeId: string,
  pageId: OfficePageId,
  fields: OfficeConfiguredFields | undefined,
  partial: boolean
): { ok: true; data: OfficeConfiguredFields } | { ok: false; response: Response } {
  const extraSkip = ECOM_EXTRA_CORE_KEYS[pageId];
  const rules = getOfficePageFields(db, officeId, pageId).filter((r) => !extraSkip?.has(r.key));
  if (rules.length === 0 && (!fields || Object.keys(fields).length === 0)) {
    return { ok: true, data: {} };
  }
  const result = validateOfficeConfiguredFields(fields ?? {}, rules, { partial });
  if (!result.valid) {
    return {
      ok: false,
      response: errorResponse(422, CODES.validationError, "Validation failed", result.details),
    };
  }
  return { ok: true, data: result.data ?? {} };
}

function resolveUploadedImage(
  state: OfficeMockState,
  imageObjectKey: string | null | undefined
): { ok: true; image: ProductImageDto | null | undefined } | { ok: false; response: Response } {
  if (imageObjectKey === undefined) return { ok: true, image: undefined };
  if (imageObjectKey === null) return { ok: true, image: null };
  for (const entry of state.ecommerce.media.values()) {
    if (entry.objectKey === imageObjectKey && entry.uploaded && entry.uploadedAt) {
      return {
        ok: true,
        image: {
          id: entry.id,
          objectKey: entry.objectKey,
          url: entry.assetUrl,
          fileName: entry.fileName,
          mimeType: entry.mimeType,
          sizeBytes: entry.sizeBytes,
          uploadedAt: entry.uploadedAt,
        },
      };
    }
  }
  return {
    ok: false,
    response: errorResponse(404, CODES.mediaNotFound, "Uploaded image not found for objectKey"),
  };
}

export function createEcommerceProduct(
  db: DataStore,
  state: OfficeMockState,
  body: CreateEcommerceProductRequest,
  actorName: string
): Response {
  const skuLower = body.sku.toLowerCase();
  if (state.ecommerce.products.some((p) => p.sku.toLowerCase() === skuLower)) {
    return errorResponse(409, CODES.productSkuConflict, "A product with this SKU already exists", [
      { field: "sku", message: "SKU is already in use in this office" },
    ]);
  }
  const fieldsCheck = validateEcommerceFields(db, state.officeId, "products", body.fields, false);
  if (!fieldsCheck.ok) return fieldsCheck.response;

  const imgCheck = resolveUploadedImage(state, body.imageObjectKey);
  if (!imgCheck.ok) return imgCheck.response;

  const now = nowIso();
  const initialStock = body.initialStock ?? 0;
  const created: EcommerceProductDto = {
    id: newUuidV7(),
    officeId: state.officeId,
    name: body.name,
    sku: body.sku,
    priceMinor: body.priceMinor,
    currency: state.currency,
    stock: initialStock,
    committed: 0,
    unavailable: 0,
    incoming: 0,
    minimum: body.minimum,
    category: body.category,
    description: body.description,
    image: imgCheck.image ?? null,
    lifecycleStatus: "active",
    fields: fieldsCheck.data,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
  };
  state.ecommerce.products.push(created);
  if (initialStock > 0) {
    state.ecommerce.stockMovements.unshift({
      id: newUuidV7(),
      officeId: state.officeId,
      productId: created.id,
      productName: created.name,
      sku: created.sku,
      transactionType: "Stock In",
      reason: "Initial stock",
      previousStock: 0,
      change: initialStock,
      updatedStock: initialStock,
      supplierId: null,
      supplierName: null,
      referenceNumber: "",
      notes: "",
      purchaseCostMinor: null,
      currency: state.currency,
      performedBy: actorName,
      createdAt: now,
    });
  }
  notifyMockDbChanged();
  return HttpResponse.json(created, { status: 201 });
}

export function updateEcommerceProduct(
  db: DataStore,
  state: OfficeMockState,
  productId: string,
  body: UpdateEcommerceProductRequest
): Response {
  const product = state.ecommerce.products.find((p) => p.id === productId);
  if (!product) return errorResponse(404, CODES.productNotFound, "Product not found");
  if (product.lifecycleStatus === "archived") {
    return errorResponse(409, CODES.recordArchived, "Archived products are read-only until restored");
  }
  if (body.sku !== undefined) {
    const skuLower = body.sku.toLowerCase();
    if (state.ecommerce.products.some((p) => p.id !== product.id && p.sku.toLowerCase() === skuLower)) {
      return errorResponse(409, CODES.productSkuConflict, "A product with this SKU already exists", [
        { field: "sku", message: "SKU is already in use in this office" },
      ]);
    }
  }
  if (body.fields !== undefined) {
    const fieldsCheck = validateEcommerceFields(db, state.officeId, "products", body.fields, true);
    if (!fieldsCheck.ok) return fieldsCheck.response;
    product.fields = { ...product.fields, ...fieldsCheck.data };
  }
  const imgCheck = resolveUploadedImage(state, body.imageObjectKey);
  if (!imgCheck.ok) return imgCheck.response;
  if (imgCheck.image !== undefined) product.image = imgCheck.image;

  if (body.name !== undefined) product.name = body.name;
  if (body.sku !== undefined) product.sku = body.sku;
  if (body.priceMinor !== undefined) product.priceMinor = body.priceMinor;
  if (body.category !== undefined) product.category = body.category;
  if (body.description !== undefined) product.description = body.description;
  if (body.minimum !== undefined) product.minimum = body.minimum;
  product.updatedAt = nowIso();
  notifyMockDbChanged();
  return HttpResponse.json(product);
}

export function adjustEcommerceStock(
  state: OfficeMockState,
  productId: string,
  body: AdjustEcommerceStockRequest,
  actorName: string
): Response {
  const product = state.ecommerce.products.find((p) => p.id === productId);
  if (!product) return errorResponse(404, CODES.productNotFound, "Product not found");
  if (product.lifecycleStatus === "archived") {
    return errorResponse(409, CODES.recordArchived, "Archived products cannot adjust stock");
  }
  if (body.action === "add" && body.reason === "New Purchase" && !body.supplierId) {
    return errorResponse(422, CODES.validationError, "Supplier is required for New Purchase", [
      { field: "supplierId", message: "Select a supplier for a New Purchase" },
    ]);
  }
  const supplier = body.supplierId
    ? state.ecommerce.suppliers.find((s) => s.id === body.supplierId)
    : null;
  if (body.supplierId && !supplier) {
    return errorResponse(404, CODES.supplierNotFound, "Supplier not found");
  }

  const now = nowIso();
  const previousStock = product.stock;
  if (body.action === "reduce") {
    const avail = productAvailableUnits(product);
    if (body.quantity > avail) {
      return errorResponse(
        409,
        CODES.insufficientStock,
        `Cannot reduce more than ${avail} available units`
      );
    }
    product.stock = previousStock - body.quantity;
    if (body.reason === "Damaged" || body.reason === "Expired") {
      product.unavailable += body.quantity;
    }
  } else {
    product.stock = previousStock + body.quantity;
  }
  product.updatedAt = now;

  state.ecommerce.stockMovements.unshift({
    id: newUuidV7(),
    officeId: state.officeId,
    productId: product.id,
    productName: product.name,
    sku: product.sku,
    transactionType: body.action === "add" ? "Stock In" : "Stock Out",
    reason: body.reason,
    previousStock,
    change: product.stock - previousStock,
    updatedStock: product.stock,
    supplierId: supplier?.id ?? null,
    supplierName: supplier?.name ?? null,
    referenceNumber: body.referenceNumber ?? "",
    notes: body.notes ?? "",
    purchaseCostMinor: body.purchaseCostMinor ?? null,
    currency: state.currency,
    performedBy: actorName,
    createdAt: now,
  });
  notifyMockDbChanged();
  return HttpResponse.json(product);
}

export function createEcommerceOrder(
  db: DataStore,
  state: OfficeMockState,
  body: CreateEcommerceOrderRequest,
  actorName: string
): Response {
  const product = state.ecommerce.products.find(
    (p) => p.id === body.productId && p.lifecycleStatus === "active"
  );
  if (!product) return errorResponse(404, CODES.productNotFound, "Active product not found");

  const fieldsCheck = validateEcommerceFields(db, state.officeId, "orders", body.fields, false);
  if (!fieldsCheck.ok) return fieldsCheck.response;

  const status = body.status ?? "Pending";
  if (
    (status === "Pending" || status === "Processing" || status === "Shipped" || status === "Delivered") &&
    productAvailableUnits(product) < body.quantity
  ) {
    return errorResponse(
      409,
      CODES.insufficientStock,
      `Insufficient available stock for ${product.name}`
    );
  }

  const email = (body.email ?? "").trim();
  const existingCustomer = email
    ? state.ecommerce.customers.find(
        (c) => c.lifecycleStatus === "active" && c.email.toLowerCase() === email.toLowerCase()
      )
    : undefined;
  const now = nowIso();
  const orderCode = `ORD-${state.ecommerce.orderSeq++}`;
  const order: EcommerceOrderDto = {
    id: newUuidV7(),
    orderCode,
    officeId: state.officeId,
    customerId: existingCustomer?.id ?? null,
    customerName: body.customerName,
    email: email || existingCustomer?.email || "",
    phone: (body.phone ?? "").trim() || existingCustomer?.phone || "",
    address: (body.address ?? "").trim() || existingCustomer?.address || "",
    items: [
      {
        productId: product.id,
        productName: product.name,
        quantity: body.quantity,
        unitPriceMinor: product.priceMinor,
      },
    ],
    totalMinor: product.priceMinor * body.quantity,
    currency: state.currency,
    paymentStatus: body.paymentStatus ?? "Payment due",
    paymentReference: orderCode,
    status: "Cancelled",
    shippingMethod: body.shippingMethod ?? "Standard courier",
    shippingReference: "Awaiting dispatch",
    stockCommitted: false,
    stockDeducted: false,
    fields: fieldsCheck.data,
    createdAt: now,
    updatedAt: now,
  };
  const transition = applyOrderStatusTransition(state.ecommerce, order, status, actorName, now, newUuidV7);
  if (!transition.ok) {
    const httpStatus = transition.code === "OFFICE_PRODUCT_NOT_FOUND" ? 404 : 409;
    return errorResponse(httpStatus, transition.code, transition.message);
  }
  state.ecommerce.orders.unshift(order);
  notifyMockDbChanged();
  return HttpResponse.json(order, { status: 201 });
}
