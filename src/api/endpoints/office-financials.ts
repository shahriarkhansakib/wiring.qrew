import {
  OfficeExpenseDtoSchema,
  OfficeRequisitionDtoSchema,
  PaginatedOfficeExpensesResponseSchema,
  PaginatedOfficeRequisitionsResponseSchema,
  PaginatedOfficeWalletTransactionsResponseSchema,
  PaginatedOfficeWalletsResponseSchema,
  TransitionRequisitionResponseSchema,
  type ArchiveOfficeExpenseRequest,
  type CreateOfficeExpenseRequest,
  type CreateOfficeRequisitionRequest,
  type ListOfficeExpensesQuery,
  type ListOfficeRequisitionsQuery,
  type ListOfficeWalletTransactionsQuery,
  type ListOfficeWalletsQuery,
  type OfficeExpenseDto,
  type OfficeRequisitionDto,
  type PaginatedOfficeExpensesResponse,
  type PaginatedOfficeRequisitionsResponse,
  type PaginatedOfficeWalletTransactionsResponse,
  type PaginatedOfficeWalletsResponse,
  type TransitionOfficeRequisitionRequest,
  type TransitionRequisitionResponse,
  type UpdateOfficeRequisitionAmountRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function officeBase(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}`;
}

/** Office Financials API endpoints: Requisitions, Expenses, Wallets & Ledger Transactions (Issue #43). */
export const officeFinancialsApi = {
  requisitions: {
    /** GET /api/v1/offices/{officeId}/requisitions */
    list(
      officeId: string,
      query: Partial<ListOfficeRequisitionsQuery> = {},
      signal?: AbortSignal
    ): Promise<PaginatedOfficeRequisitionsResponse> {
      return apiFetch(`${officeBase(officeId)}/requisitions`, {
        query: { ...query },
        schema: PaginatedOfficeRequisitionsResponseSchema,
        signal,
      });
    },

    /** POST /api/v1/offices/{officeId}/requisitions -> 201 */
    create(officeId: string, body: CreateOfficeRequisitionRequest): Promise<OfficeRequisitionDto> {
      return apiFetch(`${officeBase(officeId)}/requisitions`, {
        method: "POST",
        body,
        schema: OfficeRequisitionDtoSchema,
      });
    },

    /** PATCH /api/v1/offices/{officeId}/requisitions/{requisitionId}/amount */
    updateAmount(
      officeId: string,
      requisitionId: string,
      body: UpdateOfficeRequisitionAmountRequest
    ): Promise<OfficeRequisitionDto> {
      return apiFetch(
        `${officeBase(officeId)}/requisitions/${encodeURIComponent(requisitionId)}/amount`,
        {
          method: "PATCH",
          body,
          schema: OfficeRequisitionDtoSchema,
        }
      );
    },

    /** POST /api/v1/offices/{officeId}/requisitions/{requisitionId}/transition */
    transition(
      officeId: string,
      requisitionId: string,
      body: TransitionOfficeRequisitionRequest
    ): Promise<TransitionRequisitionResponse> {
      return apiFetch(
        `${officeBase(officeId)}/requisitions/${encodeURIComponent(requisitionId)}/transition`,
        {
          method: "POST",
          body,
          schema: TransitionRequisitionResponseSchema,
        }
      );
    },
  },

  expenses: {
    /** GET /api/v1/offices/{officeId}/expenses */
    list(
      officeId: string,
      query: Partial<ListOfficeExpensesQuery> = {},
      signal?: AbortSignal
    ): Promise<PaginatedOfficeExpensesResponse> {
      return apiFetch(`${officeBase(officeId)}/expenses`, {
        query: { ...query },
        schema: PaginatedOfficeExpensesResponseSchema,
        signal,
      });
    },

    /** POST /api/v1/offices/{officeId}/expenses -> 201 */
    create(officeId: string, body: CreateOfficeExpenseRequest): Promise<OfficeExpenseDto> {
      return apiFetch(`${officeBase(officeId)}/expenses`, {
        method: "POST",
        body,
        schema: OfficeExpenseDtoSchema,
      });
    },

    /** POST /api/v1/offices/{officeId}/expenses/{expenseId}/archive */
    archive(
      officeId: string,
      expenseId: string,
      body: ArchiveOfficeExpenseRequest
    ): Promise<OfficeExpenseDto> {
      return apiFetch(
        `${officeBase(officeId)}/expenses/${encodeURIComponent(expenseId)}/archive`,
        {
          method: "POST",
          body,
          schema: OfficeExpenseDtoSchema,
        }
      );
    },
  },

  wallets: {
    /** GET /api/v1/offices/{officeId}/wallets */
    list(
      officeId: string,
      query: Partial<ListOfficeWalletsQuery> = {},
      signal?: AbortSignal
    ): Promise<PaginatedOfficeWalletsResponse> {
      return apiFetch(`${officeBase(officeId)}/wallets`, {
        query: { ...query },
        schema: PaginatedOfficeWalletsResponseSchema,
        signal,
      });
    },

    /** GET /api/v1/offices/{officeId}/wallets/{walletId}/transactions */
    listTransactions(
      officeId: string,
      walletId: string,
      query: Partial<ListOfficeWalletTransactionsQuery> = {},
      signal?: AbortSignal
    ): Promise<PaginatedOfficeWalletTransactionsResponse> {
      return apiFetch(
        `${officeBase(officeId)}/wallets/${encodeURIComponent(walletId)}/transactions`,
        {
          query: { ...query },
          schema: PaginatedOfficeWalletTransactionsResponseSchema,
          signal,
        }
      );
    },
  },
};
