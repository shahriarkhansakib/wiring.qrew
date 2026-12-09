import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdjustStockRequest,
  ArchiveEcommerceRecordRequest,
  CreateEcommerceCustomerRequest,
  CreateEcommerceOrderRequest,
  CreateEcommerceProductRequest,
  CreateEcommerceSupplierRequest,
  ListEcommerceCustomersQuery,
  ListEcommerceOrdersQuery,
  ListEcommerceProductsQuery,
  ListEcommerceReviewsQuery,
  ListEcommerceSuppliersQuery,
  ListStockMovementsQuery,
  PresignProductImageRequest,
  UpdateEcommerceCustomerRequest,
  UpdateEcommerceOrderFieldsRequest,
  UpdateEcommerceOrderStatusRequest,
  UpdateEcommerceProductRequest,
  UpdateEcommerceReviewStatusRequest,
  UpdateEcommerceSupplierRequest,
} from "@/contracts";
import { officeEcommerceApi } from "../endpoints/office-ecommerce";
import { officeKeys } from "../query-keys";

export function useEcommerceProducts(
  officeId: string,
  query: Partial<ListEcommerceProductsQuery> = {}
) {
  return useQuery({
    queryKey: officeKeys.ecommerce.products(officeId, query),
    queryFn: ({ signal }) => officeEcommerceApi.products.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateEcommerceProduct(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateEcommerceProductRequest) =>
      officeEcommerceApi.products.create(officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
      void qc.invalidateQueries({ queryKey: officeKeys.settings.all(officeId) });
    },
  });
}

export function useUpdateEcommerceProduct(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, body }: { productId: string; body: UpdateEcommerceProductRequest }) =>
      officeEcommerceApi.products.update(officeId, productId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useArchiveEcommerceProduct(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, body }: { productId: string; body: ArchiveEcommerceRecordRequest }) =>
      officeEcommerceApi.products.archive(officeId, productId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useUploadProductImage(officeId: string) {
  return useMutation({
    mutationFn: async (file: File) => {
      const presignBody: PresignProductImageRequest = {
        fileName: file.name,
        mimeType: file.type as PresignProductImageRequest["mimeType"],
        sizeBytes: file.size,
      };
      const presigned = await officeEcommerceApi.media.presign(officeId, presignBody);
      await officeEcommerceApi.media.upload(presigned.uploadUrl, file, presigned.headers);
      return presigned;
    },
  });
}

export function useAdjustEcommerceStock(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, body }: { productId: string; body: AdjustStockRequest }) =>
      officeEcommerceApi.products.adjustStock(officeId, productId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useEcommerceStockMovements(
  officeId: string,
  query: Partial<ListStockMovementsQuery> = {}
) {
  return useQuery({
    queryKey: officeKeys.ecommerce.stockMovements(officeId, query),
    queryFn: ({ signal }) => officeEcommerceApi.stockMovements.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useEcommerceOrders(
  officeId: string,
  query: Partial<ListEcommerceOrdersQuery> = {}
) {
  return useQuery({
    queryKey: officeKeys.ecommerce.orders(officeId, query),
    queryFn: ({ signal }) => officeEcommerceApi.orders.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateEcommerceOrder(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateEcommerceOrderRequest) =>
      officeEcommerceApi.orders.create(officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
      void qc.invalidateQueries({ queryKey: officeKeys.settings.all(officeId) });
    },
  });
}

export function useUpdateEcommerceOrderStatus(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, body }: { orderId: string; body: UpdateEcommerceOrderStatusRequest }) =>
      officeEcommerceApi.orders.updateStatus(officeId, orderId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useUpdateEcommerceOrderFields(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, body }: { orderId: string; body: UpdateEcommerceOrderFieldsRequest }) =>
      officeEcommerceApi.orders.updateFields(officeId, orderId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useEcommerceReviews(
  officeId: string,
  query: Partial<ListEcommerceReviewsQuery> = {}
) {
  return useQuery({
    queryKey: officeKeys.ecommerce.reviews(officeId, query),
    queryFn: ({ signal }) => officeEcommerceApi.reviews.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useUpdateEcommerceReviewStatus(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      reviewId,
      body,
    }: {
      reviewId: string;
      body: UpdateEcommerceReviewStatusRequest;
    }) => officeEcommerceApi.reviews.updateStatus(officeId, reviewId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useEcommerceCustomers(
  officeId: string,
  query: Partial<ListEcommerceCustomersQuery> = {}
) {
  return useQuery({
    queryKey: officeKeys.ecommerce.customers(officeId, query),
    queryFn: ({ signal }) => officeEcommerceApi.customers.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateEcommerceCustomer(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateEcommerceCustomerRequest) =>
      officeEcommerceApi.customers.create(officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useUpdateEcommerceCustomer(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      customerId,
      body,
    }: {
      customerId: string;
      body: UpdateEcommerceCustomerRequest;
    }) => officeEcommerceApi.customers.update(officeId, customerId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useArchiveEcommerceCustomer(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      customerId,
      body,
    }: {
      customerId: string;
      body: ArchiveEcommerceRecordRequest;
    }) => officeEcommerceApi.customers.archive(officeId, customerId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useEcommerceSuppliers(
  officeId: string,
  query: Partial<ListEcommerceSuppliersQuery> = {}
) {
  return useQuery({
    queryKey: officeKeys.ecommerce.suppliers(officeId, query),
    queryFn: ({ signal }) => officeEcommerceApi.suppliers.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateEcommerceSupplier(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateEcommerceSupplierRequest) =>
      officeEcommerceApi.suppliers.create(officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useUpdateEcommerceSupplier(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      supplierId,
      body,
    }: {
      supplierId: string;
      body: UpdateEcommerceSupplierRequest;
    }) => officeEcommerceApi.suppliers.update(officeId, supplierId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}

export function useArchiveEcommerceSupplier(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      supplierId,
      body,
    }: {
      supplierId: string;
      body: ArchiveEcommerceRecordRequest;
    }) => officeEcommerceApi.suppliers.archive(officeId, supplierId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.ecommerce.all(officeId) });
    },
  });
}
