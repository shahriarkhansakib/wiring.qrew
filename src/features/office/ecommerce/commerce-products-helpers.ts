import { isApiError } from "@/api";
import type { ProductDetailDto } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";

export interface OptionAxisDraft {
  readonly id: string;
  readonly name: string;
  readonly valuesText: string;
}

export interface VariantDraftRow {
  readonly key: string;
  readonly options: Record<string, string>;
  readonly sku: string;
  readonly priceMajor: string;
  readonly lowStockThreshold: string;
  readonly initialStock: string;
  readonly fields: Record<string, unknown>;
}

export function parseOptionValues(valuesText: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of valuesText.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(trimmed);
  }
  return result;
}

function skuSegment(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 6);
}

/**
 * Generates Cartesian-product variant rows from option axes (e.g. 2 options x 3 values -> 6 rows).
 * When no options are defined, produces a single default variant row with `{}` options.
 */
export function generateVariantRows(
  productName: string,
  axes: readonly OptionAxisDraft[],
  existingRows: readonly VariantDraftRow[] = []
): { readonly optionNames: string[]; readonly rows: VariantDraftRow[] } {
  const validAxes = axes
    .map((axis) => ({
      name: axis.name.trim(),
      values: parseOptionValues(axis.valuesText),
    }))
    .filter((axis) => axis.name.length > 0 && axis.values.length > 0);

  const baseSku = skuSegment(productName);
  const existingByKey = new Map(existingRows.map((row) => [row.key, row] as const));

  if (validAxes.length === 0) {
    const key = "default";
    const prev = existingByKey.get(key);
    return {
      optionNames: [],
      rows: [
        prev ?? {
          key,
          options: {},
          sku: baseSku ? `${baseSku}-01` : "",
          priceMajor: "0",
          lowStockThreshold: "0",
          initialStock: "0",
          fields: {},
        },
      ],
    };
  }

  let combos: Array<Record<string, string>> = [{}];
  for (const axis of validAxes) {
    const next: Array<Record<string, string>> = [];
    for (const combo of combos) {
      for (const value of axis.values) {
        next.push({ ...combo, [axis.name]: value });
      }
    }
    combos = next;
  }

  const optionNames = validAxes.map((a) => a.name);
  const rows: VariantDraftRow[] = combos.map((options, index) => {
    const key = optionNames.map((n) => `${n}=${options[n]}`).join("|");
    const prev = existingByKey.get(key);
    if (prev) return { ...prev, options };
    const suffix = optionNames.map((n) => skuSegment(options[n] ?? "")).filter(Boolean).join("-");
    const generatedSku = baseSku
      ? suffix
        ? `${baseSku}-${suffix}`
        : `${baseSku}-${String(index + 1).padStart(2, "0")}`
      : suffix;
    return {
      key,
      options,
      sku: generatedSku,
      priceMajor: "0",
      lowStockThreshold: "0",
      initialStock: "0",
      fields: {},
    };
  });

  return { optionNames, rows };
}

export interface ProductRowSummary {
  readonly variantCount: number;
  readonly activeVariantCount: number;
  readonly priceRangeLabel: string;
  readonly totalStock: number;
  readonly hasLowStock: boolean;
}

export function summarizeProductDetail(
  detail: ProductDetailDto | undefined,
  currency?: string | null
): ProductRowSummary | null {
  if (!detail) return null;
  const variants = detail.variants;
  const activeVariants = variants.filter((v) => v.status === "active");
  const pool = activeVariants.length > 0 ? activeVariants : variants;

  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let totalStock = 0;
  let hasLowStock = false;

  for (const v of pool) {
    if (v.priceMinor < minPrice) minPrice = v.priceMinor;
    if (v.priceMinor > maxPrice) maxPrice = v.priceMinor;
    totalStock += v.stockOnHand;
    if (v.lowStockThreshold > 0 && v.stockOnHand <= v.lowStockThreshold) {
      hasLowStock = true;
    }
  }

  const priceRangeLabel =
    pool.length === 0
      ? "—"
      : minPrice === maxPrice
        ? formatMoneyOrNeutral(minPrice, currency)
        : `${formatMoneyOrNeutral(minPrice, currency)} – ${formatMoneyOrNeutral(maxPrice, currency)}`;

  return {
    variantCount: variants.length,
    activeVariantCount: activeVariants.length,
    priceRangeLabel,
    totalStock,
    hasLowStock,
  };
}

export function mapCommerceApiErrors(
  error: unknown,
  fallback: string
): { readonly formError: string | null; readonly fieldErrors: Record<string, string> } {
  if (!isApiError(error)) {
    return {
      formError: error instanceof Error ? error.message : fallback,
      fieldErrors: {},
    };
  }
  const fieldErrors: Record<string, string> = {};
  for (const detail of error.details) {
    if (detail.field && !fieldErrors[detail.field]) {
      fieldErrors[detail.field] = detail.message;
    }
  }
  return {
    formError: Object.keys(fieldErrors).length > 0 ? null : error.message,
    fieldErrors,
  };
}
