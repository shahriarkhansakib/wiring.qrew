import {
  EcommerceCustomerDtoSchema,
  EcommerceOrderDtoSchema,
  EcommerceProductDtoSchema,
  EcommerceReviewDtoSchema,
  EcommerceSupplierDtoSchema,
  PaginatedEcommerceCustomersResponseSchema,
  PaginatedEcommerceOrdersResponseSchema,
  PaginatedEcommerceProductsResponseSchema,
  PaginatedEcommerceReviewsResponseSchema,
  PaginatedEcommerceSuppliersResponseSchema,
  PaginatedStockMovementsResponseSchema,
  PresignProductImageResponseSchema,
  type AdjustStockRequest,
  type ArchiveEcommerceRecordRequest,
  type CreateEcommerceCustomerRequest,
  type CreateEcommerceOrderRequest,
  type CreateEcommerceProductRequest,
  type CreateEcommerceSupplierRequest,
  type ListEcommerceCustomersQuery,
  type ListEcommerceOrdersQuery,
  type ListEcommerceProductsQuery,
  type ListEcommerceReviewsQuery,
  type ListEcommerceSuppliersQuery,
  type ListStockMovementsQuery,
  type PresignProductImageRequest,
  type UpdateEcommerceCustomerRequest,
  type UpdateEcommerceOrderFieldsRequest,
  type UpdateEcommerceOrderStatusRequest,
  type UpdateEcommerceProductRequest,
  type UpdateEcommerceReviewStatusRequest,
  type UpdateEcommerceSupplierRequest,
} from "@/contracts";
import { apiFetch, apiUploadPresigned } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

export const officeEcommerceApi = {
  media: {
    presign(officeId: string, body: PresignProductImageRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/media/presign`, {
        method: "POST",
        body,
        schema: PresignProductImageResponseSchema,
      });
    },
    upload(uploadUrl: string, file: Blob | ArrayBuffer, headers: Record<string, string>) {
      return apiUploadPresigned(uploadUrl, file, headers);
    },
  },
  products: {
    list(officeId: string, query: Partial<ListEcommerceProductsQuery> = {}, signal?: AbortSignal) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/products`, {
        query,
        signal,
        schema: PaginatedEcommerceProductsResponseSchema,
      });
    },
    create(officeId: string, body: CreateEcommerceProductRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/products`, {
        method: "POST",
        body,
        schema: EcommerceProductDtoSchema,
      });
    },
    update(officeId: string, productId: string, body: UpdateEcommerceProductRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/products/${enc(productId)}`, {
        method: "PATCH",
        body,
        schema: EcommerceProductDtoSchema,
      });
    },
    archive(officeId: string, productId: string, body: ArchiveEcommerceRecordRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/products/${enc(productId)}/archive`, {
        method: "POST",
        body,
        schema: EcommerceProductDtoSchema,
      });
    },
    adjustStock(officeId: string, productId: string, body: AdjustStockRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/products/${enc(productId)}/stock`, {
        method: "POST",
        body,
        schema: EcommerceProductDtoSchema,
      });
    },
  },
  stockMovements: {
    list(officeId: string, query: Partial<ListStockMovementsQuery> = {}, signal?: AbortSignal) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/stock-movements`, {
        query,
        signal,
        schema: PaginatedStockMovementsResponseSchema,
      });
    },
  },
  orders: {
    list(officeId: string, query: Partial<ListEcommerceOrdersQuery> = {}, signal?: AbortSignal) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/orders`, {
        query,
        signal,
        schema: PaginatedEcommerceOrdersResponseSchema,
      });
    },
    create(officeId: string, body: CreateEcommerceOrderRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/orders`, {
        method: "POST",
        body,
        schema: EcommerceOrderDtoSchema,
      });
    },
    updateStatus(officeId: string, orderId: string, body: UpdateEcommerceOrderStatusRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/orders/${enc(orderId)}/status`, {
        method: "POST",
        body,
        schema: EcommerceOrderDtoSchema,
      });
    },
    updateFields(officeId: string, orderId: string, body: UpdateEcommerceOrderFieldsRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/orders/${enc(orderId)}/fields`, {
        method: "PATCH",
        body,
        schema: EcommerceOrderDtoSchema,
      });
    },
  },
  reviews: {
    list(officeId: string, query: Partial<ListEcommerceReviewsQuery> = {}, signal?: AbortSignal) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/reviews`, {
        query,
        signal,
        schema: PaginatedEcommerceReviewsResponseSchema,
      });
    },
    updateStatus(officeId: string, reviewId: string, body: UpdateEcommerceReviewStatusRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/reviews/${enc(reviewId)}`, {
        method: "PATCH",
        body,
        schema: EcommerceReviewDtoSchema,
      });
    },
  },
  customers: {
    list(officeId: string, query: Partial<ListEcommerceCustomersQuery> = {}, signal?: AbortSignal) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/customers`, {
        query,
        signal,
        schema: PaginatedEcommerceCustomersResponseSchema,
      });
    },
    create(officeId: string, body: CreateEcommerceCustomerRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/customers`, {
        method: "POST",
        body,
        schema: EcommerceCustomerDtoSchema,
      });
    },
    update(officeId: string, customerId: string, body: UpdateEcommerceCustomerRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/customers/${enc(customerId)}`, {
        method: "PATCH",
        body,
        schema: EcommerceCustomerDtoSchema,
      });
    },
    archive(officeId: string, customerId: string, body: ArchiveEcommerceRecordRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/customers/${enc(customerId)}/archive`, {
        method: "POST",
        body,
        schema: EcommerceCustomerDtoSchema,
      });
    },
  },
  suppliers: {
    list(officeId: string, query: Partial<ListEcommerceSuppliersQuery> = {}, signal?: AbortSignal) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/suppliers`, {
        query,
        signal,
        schema: PaginatedEcommerceSuppliersResponseSchema,
      });
    },
    create(officeId: string, body: CreateEcommerceSupplierRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/suppliers`, {
        method: "POST",
        body,
        schema: EcommerceSupplierDtoSchema,
      });
    },
    update(officeId: string, supplierId: string, body: UpdateEcommerceSupplierRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/suppliers/${enc(supplierId)}`, {
        method: "PATCH",
        body,
        schema: EcommerceSupplierDtoSchema,
      });
    },
    archive(officeId: string, supplierId: string, body: ArchiveEcommerceRecordRequest) {
      return apiFetch(`/offices/${enc(officeId)}/ecommerce/suppliers/${enc(supplierId)}/archive`, {
        method: "POST",
        body,
        schema: EcommerceSupplierDtoSchema,
      });
    },
  },
};
