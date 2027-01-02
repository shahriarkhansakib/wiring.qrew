import type { SortOrder } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { formatDhakaDate } from "@/lib/summary-format";
import { getCommerceOfficeState } from "./commerce-products-state";
import type { OfficeMockState } from "./office-state";

/*
 * Sorting, search and ranges of the money lists (expenses, requisitions, wallets, payments), as in
 * Qrew's `db/money-list.ts`.
 */

interface MoneyRecord {
  readonly id: string;
  readonly createdAt: string;
}

interface MoneyListQuery<Sort extends string> {
  readonly sort: Sort;
  readonly order: SortOrder;
  readonly search?: string | undefined;
  readonly minAmountMinor?: number | undefined;
  readonly maxAmountMinor?: number | undefined;
  readonly minBalanceMinor?: number | undefined;
  readonly maxBalanceMinor?: number | undefined;
  readonly createdFrom?: string | undefined;
  readonly createdTo?: string | undefined;
}

interface MoneyListFields<T, Sort extends string> {
  /** The amount, or a wallet's balance. */
  readonly amount: (row: T) => number;
  /** Any of these may contain the search text. */
  readonly searchIn: (row: T) => readonly (string | null | undefined)[];
  /** `created` sorts by the time of creation, then the id. */
  readonly sortBy: Record<Exclude<Sort, "created">, (row: T) => string | number>;
}

function compare(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

/** Filters and sorts a whole list. The id is always the last key, so pages never repeat a row. */
export function applyMoneyListQuery<T extends MoneyRecord, Sort extends string>(
  rows: readonly T[],
  query: MoneyListQuery<Sort>,
  fields: MoneyListFields<T, Sort>
): T[] {
  const { sort, order, createdFrom, createdTo } = query;
  const min = query.minAmountMinor ?? query.minBalanceMinor;
  const max = query.maxAmountMinor ?? query.maxBalanceMinor;
  const text = query.search?.toLowerCase();

  const matching = rows.filter((row) => {
    const amount = fields.amount(row);
    if (min !== undefined && amount < min) return false;
    if (max !== undefined && amount > max) return false;
    const createdOn = formatDhakaDate(row.createdAt);
    if (createdFrom && createdOn < createdFrom) return false;
    if (createdTo && createdOn > createdTo) return false;
    return !text || fields.searchIn(row).some((value) => value?.toLowerCase().includes(text));
  });

  const sortKey =
    sort === "created"
      ? (row: T) => row.createdAt
      : fields.sortBy[sort as Exclude<Sort, "created">];
  const direction = order === "asc" ? 1 : -1;
  return matching.sort(
    (a, b) => direction * (compare(sortKey(a), sortKey(b)) || compare(a.id, b.id))
  );
}

/** Client names by lowercase id, for search and sorting. */
export function clientNamesOf(
  db: DataStore,
  tenantId: string,
  officeId: string
): ReadonlyMap<string, string> {
  const { customers } = getCommerceOfficeState(db, tenantId, officeId);
  return new Map(customers.map((c) => [c.id.toLowerCase(), c.name]));
}

export function walletNameOf(state: OfficeMockState, walletId: string): string | undefined {
  return state.wallets.find((w) => w.id.toLowerCase() === walletId.toLowerCase())?.name;
}
