import {
  UuidV7Schema,
  type ExpenseCategoryDto,
  type WalletDto,
  type WalletTransactionDto,
  type WalletTransactionKind,
} from "@/contracts";
import { getMockDb } from "./db";
import { errorResponse } from "./http";
import { resolveTenantAndOffice } from "./office-role-mappers";
import { newUuidV7, resolveOffice, type OfficeMockState } from "./office-state";

export function seedDefaultExpenseCategories(createdAt: string): ExpenseCategoryDto[] {
  return [
    { id: newUuidV7(), name: "Fuel", token: "FUEL", status: "active", createdAt },
    { id: newUuidV7(), name: "Port Clearance", token: "PORT_CLEARANCE", status: "active", createdAt },
    { id: newUuidV7(), name: "Courier", token: "COURIER", status: "active", createdAt },
  ];
}

export function seedDefaultWalletTransactions(
  wallets: readonly WalletDto[],
  createdAt: string
): WalletTransactionDto[] {
  return wallets
    .filter((w) => w.balanceMinor !== 0)
    .map((w) => ({
      id: newUuidV7(),
      walletId: w.id,
      kind: "disbursement",
      amountMinor: w.balanceMinor,
      balanceAfterMinor: w.balanceMinor,
      requisitionId: null,
      expenseId: null,
      reason: "Initial balance",
      note: null,
      performedBy: w.ownerMembershipId,
      createdAt,
    }));
}

export function resolveTenantOfficeState(params: Record<string, unknown>) {
  const db = getMockDb();
  const resolved = resolveTenantAndOffice(db, params);
  if ("response" in resolved) return resolved;
  const officeResolved = resolveOffice(db, { officeId: resolved.officeRecord.id });
  if ("response" in officeResolved) return officeResolved;
  return { ...resolved, state: officeResolved.state };
}

export function parseUuidParam(raw: unknown, field: string) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", `Invalid ${field}`, [
        { field, message: `Expected a UUIDv7 ${field}` },
      ]),
    };
  }
  return { id: parsed.data };
}

export function ensureOwnWallet(
  state: OfficeMockState,
  ownerMembershipId: string,
  name: string,
  createdAt: string
): WalletDto {
  const existing = state.wallets.find(
    (w) => w.ownerMembershipId.toLowerCase() === ownerMembershipId.toLowerCase()
  );
  if (existing) return existing;

  const created: WalletDto = {
    id: newUuidV7(),
    ownerMembershipId,
    name,
    balanceMinor: 0,
    createdAt,
  };
  state.wallets.unshift(created);
  return created;
}

export function postWalletEntry(
  state: OfficeMockState,
  wallet: WalletDto,
  entry: {
    kind: WalletTransactionKind;
    amountMinor: number;
    requisitionId?: string | null;
    expenseId?: string | null;
    reason?: string | null;
    note?: string | null;
    performedBy?: string | null;
    createdAt: string;
  }
): WalletTransactionDto {
  wallet.balanceMinor += entry.amountMinor;
  const staff = state.staffs.find(
    (s) => s.userId.toLowerCase() === wallet.ownerMembershipId.toLowerCase()
  );
  if (staff) {
    staff.walletBalanceMinor = wallet.balanceMinor;
    staff.updatedAt = entry.createdAt;
  }

  const txn: WalletTransactionDto = {
    id: newUuidV7(),
    walletId: wallet.id,
    kind: entry.kind,
    amountMinor: entry.amountMinor,
    balanceAfterMinor: wallet.balanceMinor,
    requisitionId: entry.requisitionId ?? null,
    expenseId: entry.expenseId ?? null,
    reason: entry.reason ?? null,
    note: entry.note ?? null,
    performedBy: entry.performedBy ?? null,
    createdAt: entry.createdAt,
  };
  state.transactions.unshift(txn);
  return txn;
}
