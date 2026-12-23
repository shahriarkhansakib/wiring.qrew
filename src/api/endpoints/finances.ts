import {
  ClientBalanceListDtoSchema,
  FinanceSummaryDtoSchema,
  LedgerEntryDtoSchema,
  LedgerStatementDtoSchema,
  PaymentListDtoSchema,
  PaymentMethodDtoSchema,
  PaymentMethodListDtoSchema,
  PaymentResultDtoSchema,
  type AdjustLedgerRequest,
  type ClientBalanceListDto,
  type CreatePaymentMethodRequest,
  type FinanceSummaryDto,
  type LedgerEntryDto,
  type LedgerStatementDto,
  type LedgerStatementQuery,
  type ListBalancesQuery,
  type ListPaymentsQuery,
  type PaymentListDto,
  type PaymentMethodDto,
  type PaymentMethodListDto,
  type PaymentResultDto,
  type RecordPaymentRequest,
  type RenamePaymentMethodRequest,
  type ReorderPaymentMethodsRequest,
  type VoidPaymentRequest,
} from "@/contracts";
import { apiFetch } from "../client";
import { officeSetupPath, type SetupScope } from "../office-path";

function financesBase(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/finances`;
}

export function createPaymentMethodsApi(scope: SetupScope) {
  const base = (tenantId: string, officeId: string) =>
    `${officeSetupPath(scope, tenantId, officeId)}/finances`;

  return {
    /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/finances/payment-methods */
    listPaymentMethods(
      tenantId: string,
      officeId: string,
      signal?: AbortSignal
    ): Promise<PaymentMethodListDto> {
      return apiFetch(`${base(tenantId, officeId)}/payment-methods`, {
        schema: PaymentMethodListDtoSchema,
        signal,
      });
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/finances/payment-methods -> 201 */
    createPaymentMethod(
      tenantId: string,
      officeId: string,
      body: CreatePaymentMethodRequest
    ): Promise<PaymentMethodDto> {
      return apiFetch(`${base(tenantId, officeId)}/payment-methods`, {
        method: "POST",
        body,
        schema: PaymentMethodDtoSchema,
      });
    },

    /** PATCH /api/v1/tenants/{tenantId}/offices/{officeId}/finances/payment-methods/{methodId} */
    renamePaymentMethod(
      tenantId: string,
      officeId: string,
      methodId: string,
      body: RenamePaymentMethodRequest
    ): Promise<PaymentMethodDto> {
      return apiFetch(
        `${base(tenantId, officeId)}/payment-methods/${encodeURIComponent(methodId)}`,
        {
          method: "PATCH",
          body,
          schema: PaymentMethodDtoSchema,
        }
      );
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/finances/payment-methods/reorder */
    reorderPaymentMethods(
      tenantId: string,
      officeId: string,
      body: ReorderPaymentMethodsRequest
    ): Promise<PaymentMethodListDto> {
      return apiFetch(`${base(tenantId, officeId)}/payment-methods/reorder`, {
        method: "POST",
        body,
        schema: PaymentMethodListDtoSchema,
      });
    },

    /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/finances/payment-methods/{methodId}/archive */
    archivePaymentMethod(
      tenantId: string,
      officeId: string,
      methodId: string
    ): Promise<PaymentMethodDto> {
      return apiFetch(
        `${base(tenantId, officeId)}/payment-methods/${encodeURIComponent(methodId)}/archive`,
        {
          method: "POST",
          schema: PaymentMethodDtoSchema,
        }
      );
    },
  };
}

export const financesApi = {
  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/finances/summary */
  getSummary(
    tenantId: string,
    officeId: string,
    signal?: AbortSignal
  ): Promise<FinanceSummaryDto> {
    return apiFetch(`${financesBase(tenantId, officeId)}/summary`, {
      schema: FinanceSummaryDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/finances/balances */
  listBalances(
    tenantId: string,
    officeId: string,
    query: Partial<ListBalancesQuery> = {},
    signal?: AbortSignal
  ): Promise<ClientBalanceListDto> {
    return apiFetch(`${financesBase(tenantId, officeId)}/balances`, {
      query: { ...query },
      schema: ClientBalanceListDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/finances/clients/{clientId}/ledger */
  getClientLedger(
    tenantId: string,
    officeId: string,
    clientId: string,
    query: Partial<LedgerStatementQuery> = {},
    signal?: AbortSignal
  ): Promise<LedgerStatementDto> {
    return apiFetch(
      `${financesBase(tenantId, officeId)}/clients/${encodeURIComponent(clientId)}/ledger`,
      {
        query: { ...query },
        schema: LedgerStatementDtoSchema,
        signal,
      }
    );
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/finances/payments */
  listPayments(
    tenantId: string,
    officeId: string,
    query: Partial<ListPaymentsQuery> = {},
    signal?: AbortSignal
  ): Promise<PaymentListDto> {
    return apiFetch(`${financesBase(tenantId, officeId)}/payments`, {
      query: { ...query },
      schema: PaymentListDtoSchema,
      signal,
    });
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/finances/clients/{clientId}/payments -> 201 */
  recordPayment(
    tenantId: string,
    officeId: string,
    clientId: string,
    body: RecordPaymentRequest,
    idempotencyKey?: string
  ): Promise<PaymentResultDto> {
    return apiFetch(
      `${financesBase(tenantId, officeId)}/clients/${encodeURIComponent(clientId)}/payments`,
      {
        method: "POST",
        body,
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        schema: PaymentResultDtoSchema,
      }
    );
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/finances/payments/{paymentId}/void */
  voidPayment(
    tenantId: string,
    officeId: string,
    paymentId: string,
    body: VoidPaymentRequest
  ): Promise<PaymentResultDto> {
    return apiFetch(
      `${financesBase(tenantId, officeId)}/payments/${encodeURIComponent(paymentId)}/void`,
      {
        method: "POST",
        body,
        schema: PaymentResultDtoSchema,
      }
    );
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/finances/clients/{clientId}/adjustments -> 201 */
  adjustLedger(
    tenantId: string,
    officeId: string,
    clientId: string,
    body: AdjustLedgerRequest,
    idempotencyKey?: string
  ): Promise<LedgerEntryDto> {
    return apiFetch(
      `${financesBase(tenantId, officeId)}/clients/${encodeURIComponent(clientId)}/adjustments`,
      {
        method: "POST",
        body,
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        schema: LedgerEntryDtoSchema,
      }
    );
  },

  ...createPaymentMethodsApi("office"),
};
