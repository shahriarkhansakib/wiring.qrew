import {
  DEFAULT_PAYMENT_METHOD_NAMES,
  type ClientBalanceDto,
  type LedgerEntryDto,
  type LedgerEntryKind,
  type PaymentDto,
  type PaymentMethodDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { uuidV7 } from "@/lib/uuid-v7";
import { getCommerceOfficeState } from "./commerce-products-state";

export interface StoredLedgerEntry {
  id: string;
  clientId: string;
  kind: LedgerEntryKind;
  amountMinor: number;
  occurredOn: string;
  reason: string | null;
  paymentId: string | null;
  sourceType: string | null;
  sourceId: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface OfficeFinancesState {
  paymentMethods: PaymentMethodDto[];
  payments: PaymentDto[];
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
  const payments: PaymentDto[] = [];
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
      occurredOn: adjDate,
      reason: "Damaged item credit note",
      paymentId: null,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: `${adjDate}T16:00:00.000Z`,
    });
  }

  state = { paymentMethods, payments, entries, paymentSeq };
  map.set(key, state);
  return state;
}

export function sortEntriesChronologically(entries: readonly StoredLedgerEntry[]): StoredLedgerEntry[] {
  return [...entries].sort((a, b) => {
    if (a.occurredOn !== b.occurredOn) return a.occurredOn.localeCompare(b.occurredOn);
    if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
    return a.id.localeCompare(b.id);
  });
}

export function computeClientBalanceMinor(
  entries: readonly StoredLedgerEntry[],
  clientId: string
): number {
  let sum = 0;
  for (const e of entries) {
    if (e.clientId.toLowerCase() === clientId.toLowerCase()) {
      sum += e.amountMinor;
    }
  }
  return sum;
}

export function buildClientStatement(
  entries: readonly StoredLedgerEntry[],
  clientId: string,
  from?: string,
  to?: string
): {
  openingBalanceMinor: number;
  closingBalanceMinor: number;
  balanceMinor: number;
  availableCreditMinor: number;
  items: LedgerEntryDto[];
} {
  const clientEntries = sortEntriesChronologically(
    entries.filter((e) => e.clientId.toLowerCase() === clientId.toLowerCase())
  );

  let running = 0;
  let openingBalanceMinor = 0;
  let closingBalanceMinor = 0;
  const ranged: LedgerEntryDto[] = [];

  for (const entry of clientEntries) {
    running += entry.amountMinor;
    if (from && entry.occurredOn < from) {
      openingBalanceMinor += entry.amountMinor;
      closingBalanceMinor += entry.amountMinor;
      continue;
    }
    if (to && entry.occurredOn > to) {
      continue;
    }
    closingBalanceMinor += entry.amountMinor;
    ranged.push({
      ...entry,
      balanceAfterMinor: running,
    });
  }

  const balanceMinor = running;
  const availableCreditMinor = Math.max(0, -balanceMinor);

  return {
    openingBalanceMinor,
    closingBalanceMinor,
    balanceMinor,
    availableCreditMinor,
    items: ranged,
  };
}

export function computeAllClientBalances(
  db: DataStore,
  tenantId: string,
  officeId: string,
  state: OfficeFinancesState
): ClientBalanceDto[] {
  const commerce = getCommerceOfficeState(db, tenantId, officeId);
  const nameById = new Map<string, string>();
  for (const c of commerce.customers) {
    nameById.set(c.id.toLowerCase(), c.name);
  }

  const balancesByClient = new Map<string, number>();
  for (const entry of state.entries) {
    const key = entry.clientId.toLowerCase();
    balancesByClient.set(key, (balancesByClient.get(key) ?? 0) + entry.amountMinor);
  }

  const lastPaymentByClient = new Map<string, string>();
  for (const p of state.payments) {
    if (p.status !== "recorded") continue;
    const key = p.clientId.toLowerCase();
    const prev = lastPaymentByClient.get(key);
    if (!prev || p.paidOn > prev) {
      lastPaymentByClient.set(key, p.paidOn);
    }
  }

  const result: ClientBalanceDto[] = [];
  for (const [key, balanceMinor] of balancesByClient.entries()) {
    if (balanceMinor === 0) continue;
    const originalId =
      state.entries.find((e) => e.clientId.toLowerCase() === key)?.clientId ?? key;
    result.push({
      clientId: originalId,
      clientName: nameById.get(key) ?? "Client",
      balanceMinor,
      availableCreditMinor: Math.max(0, -balanceMinor),
      lastPaymentOn: lastPaymentByClient.get(key) ?? null,
    });
  }

  return result;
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
