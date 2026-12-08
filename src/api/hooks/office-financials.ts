"use client";

import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ArchiveOfficeExpenseRequest,
  CreateOfficeExpenseRequest,
  CreateOfficeRequisitionRequest,
  ListOfficeExpensesQuery,
  ListOfficeRequisitionsQuery,
  ListOfficeWalletTransactionsQuery,
  ListOfficeWalletsQuery,
  TransitionOfficeRequisitionRequest,
  UpdateOfficeRequisitionAmountRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

function useInvalidateFinancials(officeId: string) {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.requisitions.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.expenses.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.wallets.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
      ]),
    [officeId, queryClient]
  );
}

export function useOfficeRequisitions(
  officeId: string,
  query: Partial<ListOfficeRequisitionsQuery> = {}
) {
  return useQuery({
    queryKey: officeKeys.requisitions.list(officeId, query),
    queryFn: ({ signal }) => api.office.requisitions.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateOfficeRequisition(officeId: string) {
  const invalidate = useInvalidateFinancials(officeId);
  return useMutation({
    mutationFn: (body: CreateOfficeRequisitionRequest) =>
      api.office.requisitions.create(officeId, body),
    onSettled: invalidate,
  });
}

export function useUpdateOfficeRequisitionAmount(officeId: string) {
  const invalidate = useInvalidateFinancials(officeId);
  return useMutation({
    mutationFn: ({
      requisitionId,
      body,
    }: {
      requisitionId: string;
      body: UpdateOfficeRequisitionAmountRequest;
    }) => api.office.requisitions.updateAmount(officeId, requisitionId, body),
    onSettled: invalidate,
  });
}

export function useTransitionOfficeRequisition(officeId: string) {
  const invalidate = useInvalidateFinancials(officeId);
  return useMutation({
    mutationFn: ({
      requisitionId,
      body,
    }: {
      requisitionId: string;
      body: TransitionOfficeRequisitionRequest;
    }) => api.office.requisitions.transition(officeId, requisitionId, body),
    onSettled: invalidate,
  });
}

export function useOfficeExpenses(officeId: string, query: Partial<ListOfficeExpensesQuery> = {}) {
  return useQuery({
    queryKey: officeKeys.expenses.list(officeId, query),
    queryFn: ({ signal }) => api.office.expenses.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateOfficeExpense(officeId: string) {
  const invalidate = useInvalidateFinancials(officeId);
  return useMutation({
    mutationFn: (body: CreateOfficeExpenseRequest) => api.office.expenses.create(officeId, body),
    onSettled: invalidate,
  });
}

export function useArchiveOfficeExpense(officeId: string) {
  const invalidate = useInvalidateFinancials(officeId);
  return useMutation({
    mutationFn: ({ expenseId, body }: { expenseId: string; body: ArchiveOfficeExpenseRequest }) =>
      api.office.expenses.archive(officeId, expenseId, body),
    onSettled: invalidate,
  });
}

export function useOfficeWallets(officeId: string, query: Partial<ListOfficeWalletsQuery> = {}) {
  return useQuery({
    queryKey: officeKeys.wallets.list(officeId, query),
    queryFn: ({ signal }) => api.office.wallets.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useOfficeWalletTransactions(
  officeId: string,
  walletId: string,
  query: Partial<ListOfficeWalletTransactionsQuery> = {}
) {
  return useQuery({
    queryKey: officeKeys.wallets.transactions(officeId, walletId, query),
    queryFn: ({ signal }) => api.office.wallets.listTransactions(officeId, walletId, query, signal),
    enabled: Boolean(officeId && walletId),
  });
}
