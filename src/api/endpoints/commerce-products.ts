import { z } from "zod";
import {
  FieldDefinitionDtoSchema,
  ProductDetailDtoSchema,
  ProductListDtoSchema,
  ProductVariantDtoSchema,
  type CreateFieldDefinitionRequest,
  type CreateProductRequest,
  type CreateVariantRequest,
  type CustomFieldEntity,
  type ListProductsQuery,
  type UpdateFieldDefinitionRequest,
  type UpdateProductRequest,
  type UpdateVariantRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

function officeBase(tenantId: string, officeId: string): string {
  return `/tenants/${enc(tenantId)}/offices/${enc(officeId)}`;
}

export const commerceProductsApi = {
  listFieldDefinitions(
    tenantId: string,
    officeId: string,
    entity?: CustomFieldEntity,
    signal?: AbortSignal
  ) {
    return apiFetch(`${officeBase(tenantId, officeId)}/field-definitions`, {
      query: entity ? { entity } : undefined,
      signal,
      schema: z.array(FieldDefinitionDtoSchema),
    });
  },
  createFieldDefinition(
    tenantId: string,
    officeId: string,
    body: CreateFieldDefinitionRequest
  ) {
    return apiFetch(`${officeBase(tenantId, officeId)}/field-definitions`, {
      method: "POST",
      body,
      schema: FieldDefinitionDtoSchema,
    });
  },
  updateFieldDefinition(
    tenantId: string,
    officeId: string,
    fieldId: string,
    body: UpdateFieldDefinitionRequest
  ) {
    return apiFetch(`${officeBase(tenantId, officeId)}/field-definitions/${enc(fieldId)}`, {
      method: "PATCH",
      body,
      schema: FieldDefinitionDtoSchema,
    });
  },
  retireFieldDefinition(tenantId: string, officeId: string, fieldId: string) {
    return apiFetch(`${officeBase(tenantId, officeId)}/field-definitions/${enc(fieldId)}/retire`, {
      method: "POST",
      schema: FieldDefinitionDtoSchema,
    });
  },
  listProducts(
    tenantId: string,
    officeId: string,
    query: Partial<ListProductsQuery> = {},
    signal?: AbortSignal
  ) {
    return apiFetch(`${officeBase(tenantId, officeId)}/commerce/products`, {
      query,
      signal,
      schema: ProductListDtoSchema,
    });
  },
  getProduct(tenantId: string, officeId: string, productId: string, signal?: AbortSignal) {
    return apiFetch(`${officeBase(tenantId, officeId)}/commerce/products/${enc(productId)}`, {
      signal,
      schema: ProductDetailDtoSchema,
    });
  },
  createProduct(tenantId: string, officeId: string, body: CreateProductRequest) {
    return apiFetch(`${officeBase(tenantId, officeId)}/commerce/products`, {
      method: "POST",
      body,
      schema: ProductDetailDtoSchema,
    });
  },
  updateProduct(
    tenantId: string,
    officeId: string,
    productId: string,
    body: UpdateProductRequest
  ) {
    return apiFetch(`${officeBase(tenantId, officeId)}/commerce/products/${enc(productId)}`, {
      method: "PATCH",
      body,
      schema: ProductDetailDtoSchema,
    });
  },
  archiveProduct(tenantId: string, officeId: string, productId: string) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/commerce/products/${enc(productId)}/archive`,
      {
        method: "POST",
        schema: ProductDetailDtoSchema,
      }
    );
  },
  addVariant(tenantId: string, officeId: string, productId: string, body: CreateVariantRequest) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/commerce/products/${enc(productId)}/variants`,
      {
        method: "POST",
        body,
        schema: ProductVariantDtoSchema,
      }
    );
  },
  updateVariant(
    tenantId: string,
    officeId: string,
    variantId: string,
    body: UpdateVariantRequest
  ) {
    return apiFetch(`${officeBase(tenantId, officeId)}/commerce/variants/${enc(variantId)}`, {
      method: "PATCH",
      body,
      schema: ProductVariantDtoSchema,
    });
  },
  archiveVariant(tenantId: string, officeId: string, variantId: string) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/commerce/variants/${enc(variantId)}/archive`,
      {
        method: "POST",
        schema: ProductVariantDtoSchema,
      }
    );
  },
};
