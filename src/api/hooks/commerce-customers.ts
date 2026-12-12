"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateCustomerRequest,
  ListCustomersQuery,
  UpdateCustomerRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useCommerceCustomers(
  tenantId: string,
  officeId: string,
  query: Partial<ListCustomersQuery> = {}
) {
  return useQuery({
    queryKey: queryKeys.commerce.customers(tenantId, officeId, query),
    queryFn: ({ signal }) => api.commerce.listCustomers(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

export function useCommerceCustomer(
  tenantId: string,
  officeId: string,
  customerId: string | null
) {
  return useQuery({
    queryKey: queryKeys.commerce.customerDetail(tenantId, officeId, customerId ?? ""),
    queryFn: ({ signal }) => api.commerce.getCustomer(tenantId, officeId, customerId!, signal),
    enabled: Boolean(tenantId && officeId && customerId),
  });
}

export function useCreateCommerceCustomer(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCustomerRequest) =>
      api.commerce.createCustomer(tenantId, officeId, body),
    onSuccess: (created) => {
      qc.setQueryData(queryKeys.commerce.customerDetail(tenantId, officeId, created.id), created);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useUpdateCommerceCustomer(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      customerId,
      body,
    }: {
      customerId: string;
      body: UpdateCustomerRequest;
    }) => api.commerce.updateCustomer(tenantId, officeId, customerId, body),
    onSuccess: (updated) => {
      qc.setQueryData(queryKeys.commerce.customerDetail(tenantId, officeId, updated.id), updated);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}

export function useArchiveCommerceCustomer(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (customerId: string) =>
      api.commerce.archiveCustomer(tenantId, officeId, customerId),
    onSuccess: (archived) => {
      qc.setQueryData(queryKeys.commerce.customerDetail(tenantId, officeId, archived.id), archived);
      void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
    },
  });
}
