"use client";

import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdjustWalletRequest,
  ApproveRequisitionRequest,
  CreateExpenseCategoryRequest,
  CreateExpenseRequest,
  CreateRequisitionRequest,
  CreateWalletRequest,
  ExpenseTotalsQuery,
  ListExpensesQuery,
  ListFilesQuery,
  ListRequisitionsQuery,
  ListWalletsQuery,
  PaginationQuery,
  RejectRequisitionRequest,
  SettleWalletRequest,
  UpdateExpenseCategoryRequest,
  VoidExpenseRequest,
} from "@/contracts";
import { officeSetupApi } from "../endpoints/office-setup";
import { setupQueryKey, useSetupScope } from "../setup-scope";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

function useInvalidateFinancials(tenantId: string, officeId: string) {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.requisitions.all(tenantId, officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.expenses.all(tenantId, officeId) }),
        queryClient.invalidateQueries({
          queryKey: officeKeys.expenseCategories.all(tenantId, officeId),
        }),
        queryClient.invalidateQueries({ queryKey: officeKeys.wallets.all(tenantId, officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) }),
      ]),
    [tenantId, officeId, queryClient]
  );
}

// ---------- Wallets ----------

export function useOfficeWallets(
  tenantId: string,
  officeId: string,
  query: Partial<ListWalletsQuery> = {},
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: officeKeys.wallets.list(tenantId, officeId, query),
    queryFn: ({ signal }) => api.office.wallets.list(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options.enabled ?? true),
  });
}

export function useOfficeWallet(
  tenantId: string,
  officeId: string,
  walletId: string,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: officeKeys.wallets.detail(tenantId, officeId, walletId),
    queryFn: ({ signal }) => api.office.wallets.get(tenantId, officeId, walletId, signal),
    enabled: Boolean(tenantId && officeId && walletId) && (options.enabled ?? true),
  });
}

export function useCreateOfficeWallet(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: (body: CreateWalletRequest) => api.office.wallets.create(tenantId, officeId, body),
    onSettled: invalidate,
  });
}

export function useOfficeWalletStatement(
  tenantId: string,
  officeId: string,
  walletId: string,
  query: Partial<PaginationQuery> = {},
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: officeKeys.wallets.statement(tenantId, officeId, walletId, query),
    queryFn: ({ signal }) =>
      api.office.wallets.statement(tenantId, officeId, walletId, query, signal),
    enabled: Boolean(tenantId && officeId && walletId) && (options.enabled ?? true),
  });
}

export function useSettleOfficeWallet(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({
      walletId,
      body,
      idempotencyKey,
    }: {
      walletId: string;
      body: SettleWalletRequest;
      idempotencyKey?: string;
    }) => api.office.wallets.settle(tenantId, officeId, walletId, body, idempotencyKey),
    onSettled: invalidate,
  });
}

export function useAdjustOfficeWallet(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({
      walletId,
      body,
      idempotencyKey,
    }: {
      walletId: string;
      body: AdjustWalletRequest;
      idempotencyKey?: string;
    }) => api.office.wallets.adjust(tenantId, officeId, walletId, body, idempotencyKey),
    onSettled: invalidate,
  });
}

// ---------- Requisitions ----------

export function useOfficeRequisitions(
  tenantId: string,
  officeId: string,
  query: Partial<ListRequisitionsQuery> = {},
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: officeKeys.requisitions.list(tenantId, officeId, query),
    queryFn: ({ signal }) => api.office.requisitions.list(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options.enabled ?? true),
  });
}

export function useCreateOfficeRequisition(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({
      body,
      idempotencyKey,
    }: {
      body: CreateRequisitionRequest;
      idempotencyKey?: string;
    }) => api.office.requisitions.create(tenantId, officeId, body, idempotencyKey),
    onSettled: invalidate,
  });
}

export function useApproveOfficeRequisition(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({
      requisitionId,
      body = {},
    }: {
      requisitionId: string;
      body?: ApproveRequisitionRequest;
    }) => api.office.requisitions.approve(tenantId, officeId, requisitionId, body),
    onSettled: invalidate,
  });
}

export function useRejectOfficeRequisition(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({
      requisitionId,
      body,
    }: {
      requisitionId: string;
      body: RejectRequisitionRequest;
    }) => api.office.requisitions.reject(tenantId, officeId, requisitionId, body),
    onSettled: invalidate,
  });
}

export function useDisburseOfficeRequisition(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: (requisitionId: string) =>
      api.office.requisitions.disburse(tenantId, officeId, requisitionId),
    onSettled: invalidate,
  });
}

// ---------- Expense Categories ----------

export function useExpenseCategories(
  tenantId: string,
  officeId: string,
  options: { enabled?: boolean } = {}
) {
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, officeKeys.expenseCategories.list(tenantId, officeId)),
    queryFn: ({ signal }) => officeSetupApi[scope].expenseCategories.list(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId) && (options.enabled ?? true),
  });
}

export function useCreateExpenseCategory(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: (body: CreateExpenseCategoryRequest) =>
      officeSetupApi[scope].expenseCategories.create(tenantId, officeId, body),
    onSettled: () => {
      void qc.invalidateQueries({
        queryKey: setupQueryKey(scope, officeKeys.expenseCategories.all(tenantId, officeId)),
      });
      void invalidate();
    },
  });
}

export function useUpdateExpenseCategory(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({
      categoryId,
      body,
    }: {
      categoryId: string;
      body: UpdateExpenseCategoryRequest;
    }) => officeSetupApi[scope].expenseCategories.update(tenantId, officeId, categoryId, body),
    onSettled: () => {
      void qc.invalidateQueries({
        queryKey: setupQueryKey(scope, officeKeys.expenseCategories.all(tenantId, officeId)),
      });
      void invalidate();
    },
  });
}

export function useArchiveExpenseCategory(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: (categoryId: string) =>
      officeSetupApi[scope].expenseCategories.archive(tenantId, officeId, categoryId),
    onSettled: () => {
      void qc.invalidateQueries({
        queryKey: setupQueryKey(scope, officeKeys.expenseCategories.all(tenantId, officeId)),
      });
      void invalidate();
    },
  });
}

// ---------- Expenses ----------

export function useOfficeExpenses(
  tenantId: string,
  officeId: string,
  query: Partial<ListExpensesQuery> = {},
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: officeKeys.expenses.list(tenantId, officeId, query),
    queryFn: ({ signal }) => api.office.expenses.list(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options.enabled ?? true),
  });
}

export function useCreateOfficeExpense(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({
      body,
      idempotencyKey,
    }: {
      body: CreateExpenseRequest;
      idempotencyKey?: string;
    }) => api.office.expenses.create(tenantId, officeId, body, idempotencyKey),
    onSettled: invalidate,
  });
}

export function useVoidOfficeExpense(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({ expenseId, body }: { expenseId: string; body: VoidExpenseRequest }) =>
      api.office.expenses.void(tenantId, officeId, expenseId, body),
    onSettled: invalidate,
  });
}

export function useExpenseTotals(
  tenantId: string,
  officeId: string,
  query: ExpenseTotalsQuery,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: officeKeys.expenses.totals(tenantId, officeId, query),
    queryFn: ({ signal }) => api.office.expenses.totals(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId && query.fileId) && (options.enabled ?? true),
  });
}

// ---------- Qrew Ops Files (read-only picker for Requisitions / Expenses) ----------

export function useQrewOfficeFiles(
  tenantId: string,
  officeId: string,
  query: Partial<ListFilesQuery> = {},
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: officeKeys.opsFiles.list(tenantId, officeId, query),
    queryFn: ({ signal }) => api.office.opsFiles.list(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options.enabled ?? true),
  });
}

// ---------- Expense receipts ----------

export function useExpenseReceipts(
  tenantId: string,
  officeId: string,
  expenseId: string,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: officeKeys.expenseReceipts.list(tenantId, officeId, expenseId),
    queryFn: ({ signal }) => api.office.receipts.list(tenantId, officeId, expenseId, signal),
    enabled: Boolean(tenantId && officeId && expenseId) && (options.enabled ?? true),
  });
}

/** Upload URL, direct PUT to storage, then confirm. A failure at any step attaches nothing. */
export function useAttachExpenseReceipt(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: async ({ expenseId, file }: { expenseId: string; file: Blob }) => {
      const upload = await api.office.receipts.requestUpload(tenantId, officeId, expenseId, {
        contentType: file.type,
        bytes: file.size,
      });
      await api.office.receipts.putFile(upload.uploadUrl, file);
      return api.office.receipts.confirm(tenantId, officeId, expenseId, {
        storageKey: upload.storageKey,
      });
    },
    // Also after a failure: the expense may have been voided, or the list filled up.
    onSettled: invalidate,
  });
}

/** A mutation on purpose: every Open asks for a new short-lived link and none is cached. */
export function useExpenseReceiptLink(tenantId: string, officeId: string) {
  return useMutation({
    mutationFn: ({ expenseId, receiptId }: { expenseId: string; receiptId: string }) =>
      api.office.receipts.link(tenantId, officeId, expenseId, receiptId),
    gcTime: 0,
  });
}

export function useDeleteExpenseReceipt(tenantId: string, officeId: string) {
  const invalidate = useInvalidateFinancials(tenantId, officeId);
  return useMutation({
    mutationFn: ({ expenseId, receiptId }: { expenseId: string; receiptId: string }) =>
      api.office.receipts.delete(tenantId, officeId, expenseId, receiptId),
    onSettled: invalidate,
  });
}
