// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office E-commerce workspace contracts (Issue #78).
// Currency is inherited from GET /api/v1/offices/{officeId}/settings and stamped by the server
// on every product, order, and stock movement (clients omit currency; .strict() rejects it).
// Products, Customers, and Suppliers support soft-archive only (409 OFFICE_RECORD_ARCHIVED).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import {
  PaginationQuerySchema,
  UuidV7Schema,
  createPaginatedResponseSchema,
} from "../qrew1/common";
import { CurrencyCodeSchema, MinorAmountSchema } from "./currency";
import {
  IsoDateTimeSchema,
  OfficeConfiguredFieldsSchema,
  OfficeRecordLifecycleStatusSchema,
  OfficeRouteParamsSchema,
} from "./office-common";
import { OfficeFileAttachmentSchema } from "./office-files";

// ---------------------------------------------------------------------------
// 1. Presigned Product Image Upload (reuses OfficeFileAttachmentSchema)
// ---------------------------------------------------------------------------

export const ALLOWED_PRODUCT_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const MAX_PRODUCT_IMAGE_BYTES = 2 * 1024 * 1024;

export const ProductImageMimeTypeSchema = z.enum(ALLOWED_PRODUCT_IMAGE_MIME_TYPES);
export type ProductImageMimeType = z.infer<typeof ProductImageMimeTypeSchema>;

const NonDataUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((value) => !value.toLowerCase().startsWith("data:"), {
    message: "Inline base64 data URLs are not allowed; use presigned upload",
  });

/** Stored product image metadata reusing OfficeFileAttachmentSchema plus object key and public URL. */
export const ProductImageDtoSchema = OfficeFileAttachmentSchema.extend({
  mimeType: ProductImageMimeTypeSchema,
  sizeBytes: z.int().min(1).max(MAX_PRODUCT_IMAGE_BYTES),
  objectKey: z.string().trim().min(1).max(255),
  url: NonDataUrlSchema,
});
export type ProductImageDto = z.infer<typeof ProductImageDtoSchema>;

export const PresignProductImageRequestSchema = z
  .object({
    fileName: z.string().trim().min(1).max(255),
    mimeType: ProductImageMimeTypeSchema,
    sizeBytes: z.int().min(1).max(MAX_PRODUCT_IMAGE_BYTES),
  })
  .strict();
export type PresignProductImageRequest = z.infer<typeof PresignProductImageRequestSchema>;

export const PresignProductImageResponseSchema = z.object({
  id: UuidV7Schema,
  objectKey: z.string().trim().min(1).max(255),
  uploadUrl: NonDataUrlSchema,
  assetUrl: NonDataUrlSchema,
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  expiresAt: IsoDateTimeSchema,
});
export type PresignProductImageResponse = z.infer<typeof PresignProductImageResponseSchema>;

// ---------------------------------------------------------------------------
// 2. Products & Inventory
// ---------------------------------------------------------------------------

export const EcommerceProductDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  name: z.string().trim().min(1).max(160),
  sku: z.string().trim().min(1).max(64),
  priceMinor: MinorAmountSchema,
  currency: CurrencyCodeSchema,
  stock: z.int().min(0),
  committed: z.int().min(0),
  unavailable: z.int().min(0),
  incoming: z.int().min(0),
  minimum: z.int().min(0),
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(2000),
  image: ProductImageDtoSchema.nullable(),
  lifecycleStatus: OfficeRecordLifecycleStatusSchema,
  fields: OfficeConfiguredFieldsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable(),
});
export type EcommerceProductDto = z.infer<typeof EcommerceProductDtoSchema>;

export const EcommerceProductRouteParamsSchema = OfficeRouteParamsSchema.extend({
  productId: UuidV7Schema,
}).strict();

export const ListEcommerceProductsQuerySchema = PaginationQuerySchema.extend({
  lifecycleStatus: OfficeRecordLifecycleStatusSchema.optional(),
  category: z.string().trim().max(80).optional(),
  stockStatus: z.enum(["in_stock", "low_stock", "out_of_stock"]).optional(),
  search: z.string().trim().max(120).optional(),
}).strict();
export type ListEcommerceProductsQuery = z.infer<typeof ListEcommerceProductsQuerySchema>;

export const PaginatedEcommerceProductsResponseSchema = createPaginatedResponseSchema(
  EcommerceProductDtoSchema
);
export type PaginatedEcommerceProductsResponse = z.infer<
  typeof PaginatedEcommerceProductsResponseSchema
>;

export const CreateEcommerceProductRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    sku: z.string().trim().min(1).max(64),
    priceMinor: MinorAmountSchema,
    category: z.string().trim().min(1).max(80),
    description: z.string().trim().min(1).max(2000),
    minimum: z.int().min(0).max(1_000_000),
    initialStock: z.int().min(0).max(1_000_000).optional(),
    imageObjectKey: z.string().trim().min(1).max(255).nullable().optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();
export type CreateEcommerceProductRequest = z.infer<typeof CreateEcommerceProductRequestSchema>;

export const UpdateEcommerceProductRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    sku: z.string().trim().min(1).max(64).optional(),
    priceMinor: MinorAmountSchema.optional(),
    category: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().min(1).max(2000).optional(),
    minimum: z.int().min(0).max(1_000_000).optional(),
    imageObjectKey: z.string().trim().min(1).max(255).nullable().optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Provide at least one field to update",
  });
export type UpdateEcommerceProductRequest = z.infer<typeof UpdateEcommerceProductRequestSchema>;

export const ArchiveEcommerceRecordRequestSchema = z
  .object({
    archived: z.boolean(),
  })
  .strict();
export type ArchiveEcommerceRecordRequest = z.infer<typeof ArchiveEcommerceRecordRequestSchema>;

export const StockMovementDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  productId: UuidV7Schema,
  productName: z.string().trim().min(1).max(160),
  sku: z.string().trim().min(1).max(64),
  transactionType: z.string().trim().min(1).max(80),
  reason: z.string().trim().min(1).max(120),
  previousStock: z.int().min(0),
  change: z.int(),
  updatedStock: z.int().min(0),
  supplierId: UuidV7Schema.nullable(),
  supplierName: z.string().trim().max(160).nullable(),
  referenceNumber: z.string().trim().max(120),
  notes: z.string().trim().max(500),
  purchaseCostMinor: MinorAmountSchema.nullable(),
  currency: CurrencyCodeSchema,
  performedBy: z.string().trim().min(1).max(120),
  createdAt: IsoDateTimeSchema,
});
export type StockMovementDto = z.infer<typeof StockMovementDtoSchema>;

export const ListStockMovementsQuerySchema = PaginationQuerySchema.extend({
  productId: UuidV7Schema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();
export type ListStockMovementsQuery = z.infer<typeof ListStockMovementsQuerySchema>;

export const PaginatedStockMovementsResponseSchema =
  createPaginatedResponseSchema(StockMovementDtoSchema);
export type PaginatedStockMovementsResponse = z.infer<typeof PaginatedStockMovementsResponseSchema>;

export const AdjustStockRequestSchema = z
  .object({
    action: z.enum(["add", "reduce"]),
    quantity: z.int().min(1).max(1_000_000),
    reason: z.string().trim().min(1).max(120),
    supplierId: UuidV7Schema.nullable().optional(),
    purchaseCostMinor: MinorAmountSchema.nullable().optional(),
    referenceNumber: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();
export type AdjustStockRequest = z.infer<typeof AdjustStockRequestSchema>;

// ---------------------------------------------------------------------------
// 3. Orders & Reviews
// ---------------------------------------------------------------------------

export const EcommerceOrderStatusSchema = z.enum([
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
]);
export type EcommerceOrderStatus = z.infer<typeof EcommerceOrderStatusSchema>;

export const EcommerceOrderItemDtoSchema = z.object({
  productId: UuidV7Schema,
  productName: z.string().trim().min(1).max(160),
  quantity: z.int().min(1),
  unitPriceMinor: MinorAmountSchema,
});
export type EcommerceOrderItemDto = z.infer<typeof EcommerceOrderItemDtoSchema>;

export const EcommerceOrderDtoSchema = z.object({
  id: UuidV7Schema,
  orderCode: z.string().trim().min(1).max(40),
  officeId: UuidV7Schema,
  customerId: UuidV7Schema.nullable(),
  customerName: z.string().trim().min(1).max(160),
  email: z.string().trim().max(160),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  items: z.array(EcommerceOrderItemDtoSchema).min(1),
  totalMinor: MinorAmountSchema,
  currency: CurrencyCodeSchema,
  paymentStatus: z.string().trim().min(1).max(60),
  paymentReference: z.string().trim().max(80),
  status: EcommerceOrderStatusSchema,
  shippingMethod: z.string().trim().min(1).max(80),
  shippingReference: z.string().trim().max(120),
  stockCommitted: z.boolean(),
  stockDeducted: z.boolean(),
  fields: OfficeConfiguredFieldsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type EcommerceOrderDto = z.infer<typeof EcommerceOrderDtoSchema>;

export const EcommerceOrderRouteParamsSchema = OfficeRouteParamsSchema.extend({
  orderId: UuidV7Schema,
}).strict();

export const ListEcommerceOrdersQuerySchema = PaginationQuerySchema.extend({
  status: EcommerceOrderStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();
export type ListEcommerceOrdersQuery = z.infer<typeof ListEcommerceOrdersQuerySchema>;

export const PaginatedEcommerceOrdersResponseSchema =
  createPaginatedResponseSchema(EcommerceOrderDtoSchema);
export type PaginatedEcommerceOrdersResponse = z.infer<
  typeof PaginatedEcommerceOrdersResponseSchema
>;

export const CreateEcommerceOrderRequestSchema = z
  .object({
    customerName: z.string().trim().min(1).max(160),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    productId: UuidV7Schema,
    quantity: z.int().min(1).max(100_000),
    paymentStatus: z.string().trim().min(1).max(60).optional(),
    shippingMethod: z.string().trim().min(1).max(80).optional(),
    status: EcommerceOrderStatusSchema.optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();
export type CreateEcommerceOrderRequest = z.infer<typeof CreateEcommerceOrderRequestSchema>;

export const UpdateEcommerceOrderStatusRequestSchema = z
  .object({
    status: EcommerceOrderStatusSchema,
  })
  .strict();
export type UpdateEcommerceOrderStatusRequest = z.infer<
  typeof UpdateEcommerceOrderStatusRequestSchema
>;

export const UpdateEcommerceOrderFieldsRequestSchema = z
  .object({
    fields: OfficeConfiguredFieldsSchema,
  })
  .strict();
export type UpdateEcommerceOrderFieldsRequest = z.infer<
  typeof UpdateEcommerceOrderFieldsRequestSchema
>;

export const EcommerceReviewStatusSchema = z.enum(["Published", "Hidden"]);
export type EcommerceReviewStatus = z.infer<typeof EcommerceReviewStatusSchema>;

export const EcommerceReviewDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  orderId: UuidV7Schema,
  orderCode: z.string().trim().min(1).max(40),
  productId: UuidV7Schema,
  productName: z.string().trim().min(1).max(160),
  customerId: UuidV7Schema.nullable(),
  customerName: z.string().trim().min(1).max(160),
  rating: z.int().min(1).max(5),
  comment: z.string().trim().min(1).max(1000),
  status: EcommerceReviewStatusSchema,
  createdAt: IsoDateTimeSchema,
});
export type EcommerceReviewDto = z.infer<typeof EcommerceReviewDtoSchema>;

export const EcommerceReviewRouteParamsSchema = OfficeRouteParamsSchema.extend({
  reviewId: UuidV7Schema,
}).strict();

export const ListEcommerceReviewsQuerySchema = PaginationQuerySchema.extend({
  productId: UuidV7Schema.optional(),
}).strict();
export type ListEcommerceReviewsQuery = z.infer<typeof ListEcommerceReviewsQuerySchema>;

export const PaginatedEcommerceReviewsResponseSchema =
  createPaginatedResponseSchema(EcommerceReviewDtoSchema);
export type PaginatedEcommerceReviewsResponse = z.infer<
  typeof PaginatedEcommerceReviewsResponseSchema
>;

export const UpdateEcommerceReviewStatusRequestSchema = z
  .object({
    status: EcommerceReviewStatusSchema,
  })
  .strict();
export type UpdateEcommerceReviewStatusRequest = z.infer<
  typeof UpdateEcommerceReviewStatusRequestSchema
>;

// ---------------------------------------------------------------------------
// 4. Customers & Suppliers (soft-archive only, dynamic configured fields)
// ---------------------------------------------------------------------------

export const EcommerceCustomerDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().max(160),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  lifecycleStatus: OfficeRecordLifecycleStatusSchema,
  fields: OfficeConfiguredFieldsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable(),
});
export type EcommerceCustomerDto = z.infer<typeof EcommerceCustomerDtoSchema>;

export const EcommerceCustomerRouteParamsSchema = OfficeRouteParamsSchema.extend({
  customerId: UuidV7Schema,
}).strict();

export const ListEcommerceCustomersQuerySchema = PaginationQuerySchema.extend({
  lifecycleStatus: OfficeRecordLifecycleStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();
export type ListEcommerceCustomersQuery = z.infer<typeof ListEcommerceCustomersQuerySchema>;

export const PaginatedEcommerceCustomersResponseSchema = createPaginatedResponseSchema(
  EcommerceCustomerDtoSchema
);
export type PaginatedEcommerceCustomersResponse = z.infer<
  typeof PaginatedEcommerceCustomersResponseSchema
>;

export const CreateEcommerceCustomerRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();
export type CreateEcommerceCustomerRequest = z.infer<typeof CreateEcommerceCustomerRequestSchema>;

export const UpdateEcommerceCustomerRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Provide at least one field to update",
  });
export type UpdateEcommerceCustomerRequest = z.infer<typeof UpdateEcommerceCustomerRequestSchema>;

export const EcommerceSupplierStatusSchema = z.enum(["Active", "Inactive"]);
export type EcommerceSupplierStatus = z.infer<typeof EcommerceSupplierStatusSchema>;

export const EcommerceSupplierDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  name: z.string().trim().min(1).max(160),
  contactPerson: z.string().trim().max(120),
  email: z.string().trim().max(160),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(300),
  website: z.string().trim().max(240),
  notes: z.string().trim().max(500),
  status: EcommerceSupplierStatusSchema,
  lifecycleStatus: OfficeRecordLifecycleStatusSchema,
  fields: OfficeConfiguredFieldsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable(),
});
export type EcommerceSupplierDto = z.infer<typeof EcommerceSupplierDtoSchema>;

export const EcommerceSupplierRouteParamsSchema = OfficeRouteParamsSchema.extend({
  supplierId: UuidV7Schema,
}).strict();

export const ListEcommerceSuppliersQuerySchema = PaginationQuerySchema.extend({
  lifecycleStatus: OfficeRecordLifecycleStatusSchema.optional(),
  status: EcommerceSupplierStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();
export type ListEcommerceSuppliersQuery = z.infer<typeof ListEcommerceSuppliersQuerySchema>;

export const PaginatedEcommerceSuppliersResponseSchema = createPaginatedResponseSchema(
  EcommerceSupplierDtoSchema
);
export type PaginatedEcommerceSuppliersResponse = z.infer<
  typeof PaginatedEcommerceSuppliersResponseSchema
>;

export const CreateEcommerceSupplierRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    contactPerson: z.string().trim().max(120).optional(),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    website: z.string().trim().max(240).optional(),
    notes: z.string().trim().max(500).optional(),
    status: EcommerceSupplierStatusSchema.optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();
export type CreateEcommerceSupplierRequest = z.infer<typeof CreateEcommerceSupplierRequestSchema>;

export const UpdateEcommerceSupplierRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    contactPerson: z.string().trim().max(120).optional(),
    email: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(),
    address: z.string().trim().max(300).optional(),
    website: z.string().trim().max(240).optional(),
    notes: z.string().trim().max(500).optional(),
    status: EcommerceSupplierStatusSchema.optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Provide at least one field to update",
  });
export type UpdateEcommerceSupplierRequest = z.infer<typeof UpdateEcommerceSupplierRequestSchema>;
