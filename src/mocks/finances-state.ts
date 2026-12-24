import {
  DEFAULT_PAYMENT_METHOD_NAMES,
  type LedgerEntryKind,
  type PaymentDto,
  type PaymentMethodDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { uuidV7 } from "@/lib/uuid-v7";
import { getCommerceOfficeState } from "./commerce-products-state";
import { resolveOffice } from "./office-state";

export interface StoredLedgerEntry {
  id: string;
  clientId: string;
  kind: LedgerEntryKind;
  amountMinor: number;
  /** `null` is the office currency, so a relabel moves it. */
  currency: string | null;
  occurredOn: string;
  reason: string | null;
  paymentId: string | null;
  sourceType: string | null;
  sourceId: string | null;
  createdBy: string | null;
  createdAt: string;
}

export type StoredPayment = Omit<PaymentDto, "currency"> & { currency: string | null };

export interface OfficeFinancesState {
  paymentMethods: PaymentMethodDto[];
  payments: StoredPayment[];
  entries: StoredLedgerEntry[];
  paymentSeq: number;
}

const STATE_BY_DB = new WeakMap<DataStore, Map<string, OfficeFinancesState>>();

function getStoreMap(db: DataStore): Map<string, OfficeFinancesState> {
  let map = STATE_BY_DB.get(db);
  if (!map) {
    map = new Map();
    STATE_BY_DB.set(db, map);
  }
  return map;
}

export function todayDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function offsetDateString(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return todayDateString(d);
}

function currentMonthDateString(dayOfMonth: number): string {
  const d = new Date();
  const maxDay = Math.min(dayOfMonth, d.getDate());
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(Math.max(1, maxDay)).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatMoneyReceiptNumber(seq: number): string {
  return `MR-${String(seq).padStart(4, "0")}`;
}

export function getFinancesOfficeState(
  db: DataStore,
  tenantId: string,
  officeId: string
): OfficeFinancesState {
  const map = getStoreMap(db);
  const key = `${tenantId}:${officeId}`;
  let state = map.get(key);
  if (state) return state;

  const paymentMethods: PaymentMethodDto[] = DEFAULT_PAYMENT_METHOD_NAMES.map((name, idx) => ({
    id: uuidV7(),
    name,
    status: "active",
    sortOrder: idx,
  }));

  const commerce = getCommerceOfficeState(db, tenantId, officeId);
  const customers = commerce.customers;
  const payments: StoredPayment[] = [];
  const entries: StoredLedgerEntry[] = [];
  let paymentSeq = 1;

  const cashMethod = paymentMethods[0]!;
  const bankMethod = paymentMethods[1]!;

  if (customers.length >= 1) {
    const c0 = customers[0]!;
    const chargeDate = offsetDateString(20);
    const payDate = currentMonthDateString(5);
    const payId = uuidV7();
    const mr = formatMoneyReceiptNumber(paymentSeq++);

    entries.push({
      id: uuidV7(),
      clientId: c0.id,
      kind: "charge",
      amountMinor: 150_000,
      currency: null,
      occurredOn: chargeDate,
      reason: "Order invoice charge",
      paymentId: null,
      sourceType: "invoice",
      sourceId: uuidV7(),
      createdBy: null,
      createdAt: `${chargeDate}T09:00:00.000Z`,
    });

    payments.push({
      id: payId,
      clientId: c0.id,
      number: mr,
      fileId: null,
      amountMinor: 90_000,
      currency: null,
      paidOn: payDate,
      methodId: cashMethod.id,
      methodName: cashMethod.name,
      reference: "CASH-104",
      note: "Partial settlement",
      status: "recorded",
      recordedBy: null,
      createdAt: `${payDate}T11:30:00.000Z`,
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
    });

    entries.push({
      id: uuidV7(),
      clientId: c0.id,
      kind: "payment",
      amountMinor: -90_000,
      currency: null,
      occurredOn: payDate,
      reason: null,
      paymentId: payId,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: `${payDate}T11:30:00.000Z`,
    });
  }

  if (customers.length >= 2) {
    const c1 = customers[1]!;
    const chargeDate = offsetDateString(18);
    const payDate = currentMonthDateString(8);
    const payId = uuidV7();
    const mr = formatMoneyReceiptNumber(paymentSeq++);

    entries.push({
      id: uuidV7(),
      clientId: c1.id,
      kind: "charge",
      amountMinor: 40_000,
      currency: null,
      occurredOn: chargeDate,
      reason: "Order invoice charge",
      paymentId: null,
      sourceType: "invoice",
      sourceId: uuidV7(),
      createdBy: null,
      createdAt: `${chargeDate}T10:00:00.000Z`,
    });

    payments.push({
      id: payId,
      clientId: c1.id,
      number: mr,
      fileId: null,
      amountMinor: 65_000,
      currency: null,
      paidOn: payDate,
      methodId: bankMethod.id,
      methodName: bankMethod.name,
      reference: "TXN-8821",
      note: "Advance deposit included",
      status: "recorded",
      recordedBy: null,
      createdAt: `${payDate}T14:15:00.000Z`,
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
    });

    entries.push({
      id: uuidV7(),
      clientId: c1.id,
      kind: "payment",
      amountMinor: -65_000,
      currency: null,
      occurredOn: payDate,
      reason: null,
      paymentId: payId,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: `${payDate}T14:15:00.000Z`,
    });
  }

  if (customers.length >= 3) {
    const c2 = customers[2]!;
    const chargeDate = offsetDateString(10);
    const adjDate = offsetDateString(4);

    entries.push({
      id: uuidV7(),
      clientId: c2.id,
      kind: "charge",
      amountMinor: 30_000,
      currency: null,
      occurredOn: chargeDate,
      reason: "Order invoice charge",
      paymentId: null,
      sourceType: "invoice",
      sourceId: uuidV7(),
      createdBy: null,
      createdAt: `${chargeDate}T08:45:00.000Z`,
    });

    entries.push({
      id: uuidV7(),
      clientId: c2.id,
      kind: "adjustment",
      amountMinor: -5_000,
      currency: null,
      occurredOn: adjDate,
      reason: "Damaged item credit note",
      paymentId: null,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: `${adjDate}T16:00:00.000Z`,
    });
  
    entries.push({
      id: uuidV7(),
      clientId: c2.id,
      kind: "charge",
      amountMinor: 120_000,
      currency: "USD",
      occurredOn: chargeDate,
      reason: "Invoice in US dollars",
      paymentId: null,
      sourceType: "invoice",
      sourceId: uuidV7(),
      createdBy: null,
      createdAt: `${chargeDate}T09:15:00.000Z`,
    });
  }

  state = { paymentMethods, payments, entries, paymentSeq };
  map.set(key, state);
  return state;
}

/** The office's currency; amounts stored without one are in it. */
export function financeOfficeCurrency(db: DataStore, officeId: string): string {
  const resolved = resolveOffice(db, { officeId });
  return "state" in resolved ? resolved.state.currency : "USD";
}

/** What is stored for a requested currency: nothing for the office's own. */
export function storedCurrency(requested: string | undefined, officeCurrency: string): string | null {
  return requested && requested !== officeCurrency ? requested : null;
}

export function toPaymentDto(payment: StoredPayment, officeCurrency: string): PaymentDto {
  return { ...payment, currency: payment.currency ?? officeCurrency };
}

export function clientExistsInOffice(
  db: DataStore,
  tenantId: string,
  officeId: string,
  clientId: string
): boolean {
  const commerce = getCommerceOfficeState(db, tenantId, officeId);
  return commerce.customers.some((c) => c.id.toLowerCase() === clientId.toLowerCase());
}
