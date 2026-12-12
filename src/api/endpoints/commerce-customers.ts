import {
  CustomerDetailDtoSchema,
  CustomerListDtoSchema,
  type CreateCustomerRequest,
  type ListCustomersQuery,
  type UpdateCustomerRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

function commerceBase(tenantId: string, officeId: string): string {
  return `/tenants/${enc(tenantId)}/offices/${enc(officeId)}/commerce`;
}

export const commerceCustomersApi = {
  listCustomers(
    tenantId: string,
    officeId: string,
    query: Partial<ListCustomersQuery> = {},
    signal?: AbortSignal
  ) {
    return apiFetch(`${commerceBase(tenantId, officeId)}/customers`, {
      query,
      signal,
      schema: CustomerListDtoSchema,
    });
  },
  getCustomer(tenantId: string, officeId: string, customerId: string, signal?: AbortSignal) {
    return apiFetch(`${commerceBase(tenantId, officeId)}/customers/${enc(customerId)}`, {
      signal,
      schema: CustomerDetailDtoSchema,
    });
  },
  createCustomer(tenantId: string, officeId: string, body: CreateCustomerRequest) {
    return apiFetch(`${commerceBase(tenantId, officeId)}/customers`, {
      method: "POST",
      body,
      schema: CustomerDetailDtoSchema,
    });
  },
  updateCustomer(
    tenantId: string,
    officeId: string,
    customerId: string,
    body: UpdateCustomerRequest
  ) {
    return apiFetch(`${commerceBase(tenantId, officeId)}/customers/${enc(customerId)}`, {
      method: "PATCH",
      body,
      schema: CustomerDetailDtoSchema,
    });
  },
  archiveCustomer(tenantId: string, officeId: string, customerId: string) {
    return apiFetch(`${commerceBase(tenantId, officeId)}/customers/${enc(customerId)}/archive`, {
      method: "POST",
      schema: CustomerDetailDtoSchema,
    });
  },
};
