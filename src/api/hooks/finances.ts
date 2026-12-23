"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdjustLedgerRequest,
  CreatePaymentMethodRequest,
  LedgerStatementQuery,
  ListBalancesQuery,
  ListPaymentsQuery,
  RecordPaymentRequest,
  RenamePaymentMethodRequest,
  ReorderPaymentMethodsRequest,
  VoidPaymentRequest,
} from "@/contracts";
import { officeSetupApi } from "../endpoints/office-setup";
import { setupQueryKey, useSetupScope } from "../setup-scope";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useFinanceSummary(
  tenantId: string,
  officeId: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.finances.summary(tenantId, officeId),
    queryFn: ({ signal }) => api.finances.getSummary(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useFinanceBalances(
  tenantId: string,
  officeId: string,
  query: Partial<ListBalancesQuery> = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.finances.balances(tenantId, officeId, query),
    queryFn: ({ signal }) => api.finances.listBalances(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useClientLedger(
  tenantId: string,
  officeId: string,
  clientId: string | null,
  query: Partial<LedgerStatementQuery> = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.finances.ledger(tenantId, officeId, clientId ?? "", query),
    queryFn: ({ signal }) =>
      api.finances.getClientLedger(tenantId, officeId, clientId!, query, signal),
    enabled: Boolean(tenantId && officeId && clientId) && (options?.enabled ?? true),
  });
}

export function useFinancePayments(
  tenantId: string,
  officeId: string,
  query: Partial<ListPaymentsQuery> = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.finances.payments(tenantId, officeId, query),
    queryFn: ({ signal }) => api.finances.listPayments(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function usePaymentMethods(
  tenantId: string,
  officeId: string,
  options?: { enabled?: boolean }
) {
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, queryKeys.finances.paymentMethods(tenantId, officeId)),
    queryFn: ({ signal }) => officeSetupApi[scope].paymentMethods.listPaymentMethods(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useRecordPayment(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      clientId,
      body,
      idempotencyKey,
    }: {
      clientId: string;
      body: RecordPaymentRequest;
      idempotencyKey?: string;
    }) => api.finances.recordPayment(tenantId, officeId, clientId, body, idempotencyKey),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finances.all(tenantId, officeId) });
    },
  });
}

export function useVoidPayment(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ paymentId, body }: { paymentId: string; body: VoidPaymentRequest }) =>
      api.finances.voidPayment(tenantId, officeId, paymentId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finances.all(tenantId, officeId) });
    },
  });
}

export function useAdjustLedger(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      clientId,
      body,
      idempotencyKey,
    }: {
      clientId: string;
      body: AdjustLedgerRequest;
      idempotencyKey?: string;
    }) => api.finances.adjustLedger(tenantId, officeId, clientId, body, idempotencyKey),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.finances.all(tenantId, officeId) });
    },
  });
}

export function useCreatePaymentMethod(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePaymentMethodRequest) =>
      officeSetupApi[scope].paymentMethods.createPaymentMethod(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: setupQueryKey(scope, queryKeys.finances.paymentMethods(tenantId, officeId)),
      });
    },
  });
}

export function useRenamePaymentMethod(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ methodId, body }: { methodId: string; body: RenamePaymentMethodRequest }) =>
      officeSetupApi[scope].paymentMethods.renamePaymentMethod(tenantId, officeId, methodId, body),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: setupQueryKey(scope, queryKeys.finances.paymentMethods(tenantId, officeId)),
      });
    },
  });
}

export function useReorderPaymentMethods(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ReorderPaymentMethodsRequest) =>
      officeSetupApi[scope].paymentMethods.reorderPaymentMethods(tenantId, officeId, body),
    onSuccess: (updated) => {
      qc.setQueryData(setupQueryKey(scope, queryKeys.finances.paymentMethods(tenantId, officeId)), updated);
      void qc.invalidateQueries({
        queryKey: setupQueryKey(scope, queryKeys.finances.paymentMethods(tenantId, officeId)),
      });
    },
  });
}

export function useArchivePaymentMethod(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (methodId: string) =>
      officeSetupApi[scope].paymentMethods.archivePaymentMethod(tenantId, officeId, methodId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: setupQueryKey(scope, queryKeys.finances.paymentMethods(tenantId, officeId)),
      });
    },
  });
}
