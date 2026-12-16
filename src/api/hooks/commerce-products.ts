"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateFieldDefinitionRequest,
  CreateProductRequest,
  CreateVariantRequest,
  CustomFieldEntity,
  ListProductsQuery,
  ProductDetailDto,
  UpdateFieldDefinitionRequest,
  UpdateProductRequest,
  UpdateVariantRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useCommerceFieldDefinitions(
  tenantId: string,
  officeId: string,
  entity?: CustomFieldEntity
) {
  return useQuery({
    queryKey: queryKeys.commerce.fieldDefinitions(tenantId, officeId, entity),
    queryFn: ({ signal }) => api.commerce.listFieldDefinitions(tenantId, officeId, entity, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useCreateFieldDefinition(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFieldDefinitionRequest) =>
      api.commerce.createFieldDefinition(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["commerce", tenantId, officeId, "field-definitions"],
      });
    },
  });
}

export function useUpdateFieldDefinition(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ fieldId, body }: { fieldId: string; body: UpdateFieldDefinitionRequest }) =>
      api.commerce.updateFieldDefinition(tenantId, officeId, fieldId, body),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["commerce", tenantId, officeId, "field-definitions"],
      });
    },
  });
}

export function useRetireFieldDefinition(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fieldId: string) => api.commerce.retireFieldDefinition(tenantId, officeId, fieldId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["commerce", tenantId, officeId, "field-definitions"],
      });
    },
  });
}

export function useCommerceProducts(
  tenantId: string,
  officeId: string,
  query: Partial<ListProductsQuery> = {}
) {
  return useQuery({
    queryKey: queryKeys.commerce.products(tenantId, officeId, query),
    queryFn: ({ signal }) => api.commerce.listProducts(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useCommerceProduct(tenantId: string, officeId: string, productId: string | null) {
  return useQuery({
    queryKey: queryKeys.commerce.productDetail(tenantId, officeId, productId ?? ""),
    queryFn: ({ signal }) => api.commerce.getProduct(tenantId, officeId, productId!, signal),
    enabled: Boolean(tenantId && officeId && productId),
  });
}

/**
 * Fetches `ProductDetailDto` for each visible product on the current page so the list table
 * can show variant counts, price ranges, and total stock while matching Qrew's exact `ProductListDto`.
 */
export function useCommerceProductDetails(
  tenantId: string,
  officeId: string,
  productIds: readonly string[]
): ReadonlyMap<string, ProductDetailDto> {
  const results = useQueries({
    queries: productIds.map((productId) => ({
      queryKey: queryKeys.commerce.productDetail(tenantId, officeId, productId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.commerce.getProduct(tenantId, officeId, productId, signal),
      enabled: Boolean(tenantId && officeId && productId),
    })),
  });
  const map = new Map<string, ProductDetailDto>();
  for (let i = 0; i < productIds.length; i++) {
    const detail = results[i]?.data;
    if (detail) map.set(productIds[i]!, detail);
  }
  return map;
}

export function useCreateCommerceProduct(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateProductRequest) => api.commerce.createProduct(tenantId, officeId, body),
    onSuccess: (created) => {
      qc.setQueryData(queryKeys.commerce.productDetail(tenantId, officeId, created.id), created);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useUpdateCommerceProduct(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, body }: { productId: string; body: UpdateProductRequest }) =>
      api.commerce.updateProduct(tenantId, officeId, productId, body),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.commerce.productDetail(tenantId, officeId, updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useArchiveCommerceProduct(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (productId: string) => api.commerce.archiveProduct(tenantId, officeId, productId),
    onSuccess: (archived) => {
      qc.setQueryData(queryKeys.commerce.productDetail(tenantId, officeId, archived.id), archived);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useAddCommerceVariant(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, body }: { productId: string; body: CreateVariantRequest }) =>
      api.commerce.addVariant(tenantId, officeId, productId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useUpdateCommerceVariant(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ variantId, body }: { variantId: string; body: UpdateVariantRequest }) =>
      api.commerce.updateVariant(tenantId, officeId, variantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useArchiveCommerceVariant(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (variantId: string) => api.commerce.archiveVariant(tenantId, officeId, variantId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}
