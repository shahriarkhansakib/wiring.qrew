import {
  ExpenseCategoryDtoSchema,
  ExpenseCategoryListDtoSchema,
  ExpenseDtoSchema,
  ExpenseListDtoSchema,
  ExpenseTotalsDtoSchema,
  FileListDtoSchema,
  RequisitionDtoSchema,
  RequisitionListDtoSchema,
  WalletDtoSchema,
  WalletListDtoSchema,
  WalletStatementDtoSchema,
  WalletTransactionDtoSchema,
  type AdjustWalletRequest,
  type ApproveRequisitionRequest,
  type CreateExpenseCategoryRequest,
  type CreateExpenseRequest,
  type CreateRequisitionRequest,
  type CreateWalletRequest,
  type ExpenseCategoryDto,
  type ExpenseCategoryListDto,
  type ExpenseDto,
  type ExpenseListDto,
  type ExpenseTotalsDto,
  type ExpenseTotalsQuery,
  type FileListDto,
  type ListExpensesQuery,
  type ListFilesQuery,
  type ListRequisitionsQuery,
  type ListWalletsQuery,
  type PaginationQuery,
  type RejectRequisitionRequest,
  type RequisitionDto,
  type RequisitionListDto,
  type SettleWalletRequest,
  type UpdateExpenseCategoryRequest,
  type VoidExpenseRequest,
  type WalletDto,
  type WalletListDto,
  type WalletStatementDto,
  type WalletTransactionDto,
} from "@/contracts";
import { apiFetch } from "../client";
import { officeSetupPath, type SetupScope } from "../office-path";

function officeBase(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`;
}

export function createExpenseCategoriesApi(scope: SetupScope) {
  const base = (tenantId: string, officeId: string) => officeSetupPath(scope, tenantId, officeId);

  return {
    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/expense-categories */
    list(
      tenantId: string,
      officeId: string,
      signal?: AbortSignal
    ): Promise<ExpenseCategoryListDto> {
      return apiFetch(`${base(tenantId, officeId)}/expense-categories`, {
        schema: ExpenseCategoryListDtoSchema,
        signal,
      });
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/expense-categories -> 201 */
    create(
      tenantId: string,
      officeId: string,
      body: CreateExpenseCategoryRequest
    ): Promise<ExpenseCategoryDto> {
      return apiFetch(`${base(tenantId, officeId)}/expense-categories`, {
        method: "POST",
        body,
        schema: ExpenseCategoryDtoSchema,
      });
    },

    /** PATCH /api/v1/tenants/{tenantId}/offices/{officeId}/expense-categories/{categoryId} */
    update(
      tenantId: string,
      officeId: string,
      categoryId: string,
      body: UpdateExpenseCategoryRequest
    ): Promise<ExpenseCategoryDto> {
      return apiFetch(
        `${base(tenantId, officeId)}/expense-categories/${encodeURIComponent(categoryId)}`,
        {
          method: "PATCH",
          body,
          schema: ExpenseCategoryDtoSchema,
        }
      );
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/expense-categories/{categoryId}/archive */
    archive(
      tenantId: string,
      officeId: string,
      categoryId: string
    ): Promise<ExpenseCategoryDto> {
      return apiFetch(
        `${base(tenantId, officeId)}/expense-categories/${encodeURIComponent(categoryId)}/archive`,
        {
          method: "POST",
          schema: ExpenseCategoryDtoSchema,
        }
      );
    },
  };
}

/** Qrew Wallets, Requisitions, Expense Categories & Expenses API endpoints (Qrew #110). */
export const officeFinancialsApi = {
  wallets: {
    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/wallets */
    list(
      tenantId: string,
      officeId: string,
      query: Partial<ListWalletsQuery> = {},
      signal?: AbortSignal
    ): Promise<WalletListDto> {
      return apiFetch(`${officeBase(tenantId, officeId)}/wallets`, {
        query: { ...query },
        schema: WalletListDtoSchema,
        signal,
      });
    },

    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/wallets/{walletId} */
    get(
      tenantId: string,
      officeId: string,
      walletId: string,
      signal?: AbortSignal
    ): Promise<WalletDto> {
      return apiFetch(
        `${officeBase(tenantId, officeId)}/wallets/${encodeURIComponent(walletId)}`,
        {
          schema: WalletDtoSchema,
          signal,
        }
      );
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/wallets -> 201 */
    create(tenantId: string, officeId: string, body: CreateWalletRequest): Promise<WalletDto> {
      return apiFetch(`${officeBase(tenantId, officeId)}/wallets`, {
        method: "POST",
        body,
        schema: WalletDtoSchema,
      });
    },

    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/wallets/{walletId}/statement */
    statement(
      tenantId: string,
      officeId: string,
      walletId: string,
      query: Partial<PaginationQuery> = {},
      signal?: AbortSignal
    ): Promise<WalletStatementDto> {
      return apiFetch(
        `${officeBase(tenantId, officeId)}/wallets/${encodeURIComponent(walletId)}/statement`,
        {
          query: { ...query },
          schema: WalletStatementDtoSchema,
          signal,
        }
      );
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/wallets/{walletId}/settlements -> 201 */
    settle(
      tenantId: string,
      officeId: string,
      walletId: string,
      body: SettleWalletRequest,
      idempotencyKey?: string
    ): Promise<WalletTransactionDto> {
      return apiFetch(
        `${officeBase(tenantId, officeId)}/wallets/${encodeURIComponent(walletId)}/settlements`,
        {
          method: "POST",
          body,
          headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
          schema: WalletTransactionDtoSchema,
        }
      );
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/wallets/{walletId}/adjustments -> 201 */
    adjust(
      tenantId: string,
      officeId: string,
      walletId: string,
      body: AdjustWalletRequest,
      idempotencyKey?: string
    ): Promise<WalletTransactionDto> {
      return apiFetch(
        `${officeBase(tenantId, officeId)}/wallets/${encodeURIComponent(walletId)}/adjustments`,
        {
          method: "POST",
          body,
          headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
          schema: WalletTransactionDtoSchema,
        }
      );
    },
  },

  requisitions: {
    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions */
    list(
      tenantId: string,
      officeId: string,
      query: Partial<ListRequisitionsQuery> = {},
      signal?: AbortSignal
    ): Promise<RequisitionListDto> {
      return apiFetch(`${officeBase(tenantId, officeId)}/requisitions`, {
        query: { ...query },
        schema: RequisitionListDtoSchema,
        signal,
      });
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions -> 201 */
    create(
      tenantId: string,
      officeId: string,
      body: CreateRequisitionRequest,
      idempotencyKey?: string
    ): Promise<RequisitionDto> {
      return apiFetch(`${officeBase(tenantId, officeId)}/requisitions`, {
        method: "POST",
        body,
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        schema: RequisitionDtoSchema,
      });
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions/{requisitionId}/approve */
    approve(
      tenantId: string,
      officeId: string,
      requisitionId: string,
      body: ApproveRequisitionRequest = {}
    ): Promise<RequisitionDto> {
      return apiFetch(
        `${officeBase(tenantId, officeId)}/requisitions/${encodeURIComponent(requisitionId)}/approve`,
        {
          method: "POST",
          body,
          schema: RequisitionDtoSchema,
        }
      );
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions/{requisitionId}/reject */
    reject(
      tenantId: string,
      officeId: string,
      requisitionId: string,
      body: RejectRequisitionRequest
    ): Promise<RequisitionDto> {
      return apiFetch(
        `${officeBase(tenantId, officeId)}/requisitions/${encodeURIComponent(requisitionId)}/reject`,
        {
          method: "POST",
          body,
          schema: RequisitionDtoSchema,
        }
      );
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions/{requisitionId}/disburse */
    disburse(
      tenantId: string,
      officeId: string,
      requisitionId: string
    ): Promise<RequisitionDto> {
      return apiFetch(
        `${officeBase(tenantId, officeId)}/requisitions/${encodeURIComponent(requisitionId)}/disburse`,
        {
          method: "POST",
          schema: RequisitionDtoSchema,
        }
      );
    },
  },

  expenseCategories: createExpenseCategoriesApi("office"),

  expenses: {
    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/expenses */
    list(
      tenantId: string,
      officeId: string,
      query: Partial<ListExpensesQuery> = {},
      signal?: AbortSignal
    ): Promise<ExpenseListDto> {
      return apiFetch(`${officeBase(tenantId, officeId)}/expenses`, {
        query: { ...query },
        schema: ExpenseListDtoSchema,
        signal,
      });
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/expenses -> 201 */
    create(
      tenantId: string,
      officeId: string,
      body: CreateExpenseRequest,
      idempotencyKey?: string
    ): Promise<ExpenseDto> {
      return apiFetch(`${officeBase(tenantId, officeId)}/expenses`, {
        method: "POST",
        body,
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        schema: ExpenseDtoSchema,
      });
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/{expenseId}/void */
    void(
      tenantId: string,
      officeId: string,
      expenseId: string,
      body: VoidExpenseRequest
    ): Promise<ExpenseDto> {
      return apiFetch(
        `${officeBase(tenantId, officeId)}/expenses/${encodeURIComponent(expenseId)}/void`,
        {
          method: "POST",
          body,
          schema: ExpenseDtoSchema,
        }
      );
    },

    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/expenses/totals */
    totals(
      tenantId: string,
      officeId: string,
      query: ExpenseTotalsQuery,
      signal?: AbortSignal
    ): Promise<ExpenseTotalsDto> {
      return apiFetch(`${officeBase(tenantId, officeId)}/expenses/totals`, {
        query: { ...query },
        schema: ExpenseTotalsDtoSchema,
        signal,
      });
    },
  },

  opsFiles: {
    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/files (Qrew #112) */
    list(
      tenantId: string,
      officeId: string,
      query: Partial<ListFilesQuery> = {},
      signal?: AbortSignal
    ): Promise<FileListDto> {
      return apiFetch(`${officeBase(tenantId, officeId)}/files`, {
        query: { ...query },
        schema: FileListDtoSchema,
        signal,
      });
    },
  },
};
