import type { CurrencyCode } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { nowIso, type OfficeMockState } from "./office-state";

function deriveSymbol(code: CurrencyCode): string {
  try {
    const part = new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
    })
      .formatToParts(0)
      .find((entry) => entry.type === "currency");
    return part?.value || code;
  } catch {
    return code;
  }
}

/**
 * Relabels an office's currency across all non-issued-invoice records without converting amounts.
 * Issued invoices (`status !== "draft"`) keep the currency of their printed copy.
 */
export function relabelOfficeCurrency(
  db: DataStore,
  state: OfficeMockState,
  nextCurrency: CurrencyCode
): void {
  const now = nowIso();
  const symbol = deriveSymbol(nextCurrency);
  state.currency = nextCurrency;
  state.settingsUpdatedAt = now;

  for (const wallet of state.wallets) {
    wallet.currency = nextCurrency;
    wallet.updatedAt = now;
  }
  for (const txn of state.transactions) {
    txn.currency = nextCurrency;
  }
  for (const staff of state.staffs) {
    staff.currency = nextCurrency;
    staff.updatedAt = now;
  }
  for (const file of state.files) {
    file.currency = nextCurrency;
    file.updatedAt = now;
    for (const inv of file.invoices) {
      if (inv.status === "draft") {
        inv.currency = nextCurrency;
      }
    }
  }
  for (const req of state.requisitions) {
    req.currency = nextCurrency;
    req.updatedAt = now;
  }
  for (const exp of state.expenses) {
    exp.currency = nextCurrency;
  }
  for (const product of state.ecommerce.products) {
    product.currency = nextCurrency;
    product.updatedAt = now;
  }
  for (const order of state.ecommerce.orders) {
    order.currency = nextCurrency;
    order.updatedAt = now;
  }

  const wsConfig = db.getOfficeWorkspaceConfig(state.officeId);
  wsConfig.currencyCode = nextCurrency;
  wsConfig.currencySymbol = symbol;
  if (state.configDraft) {
    state.configDraft.currencyCode = nextCurrency;
  }
  for (const tpl of db.data.invoiceTemplates ?? []) {
    if (tpl.officeId === state.officeId) {
      tpl.currency = nextCurrency;
      tpl.currencySymbol = symbol;
      tpl.updatedAt = now;
    }
  }
}
