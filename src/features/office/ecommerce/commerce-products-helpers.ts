import { isApiError, type ApiError } from "@/api";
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
  readonly skuEdited?: boolean;
  readonly priceMajor: string;
  /** Blank means the office default, which Qrew fills in. */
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

function skuSegment(value: string, maxLen: number = 24): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/g, "");
}

/**
 * Generates Cartesian-product variant rows from option axes (e.g. 2 options x 3 values -> 6 rows).
 * When no options are defined, produces a single default variant row with `{}` options.
 * Regenerates SKUs from product name + options unless `skuEdited` is true on a matching row.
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

  const baseSku = skuSegment(productName, 24) || "PROD";
  const existingByKey = new Map(existingRows.map((row) => [row.key, row] as const));

  if (validAxes.length === 0) {
    const key = "default";
    const prev = existingByKey.get(key);
    const autoSku = `${baseSku}-01`;
    return {
      optionNames: [],
      rows: [
        prev
          ? {
              ...prev,
              sku: prev.skuEdited ? prev.sku : autoSku,
            }
          : {
              key,
              options: {},
              sku: autoSku,
              skuEdited: false,
              priceMajor: "0",
              lowStockThreshold: "",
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
    const suffix = optionNames.map((n) => skuSegment(options[n] ?? "", 12)).filter(Boolean).join("-");
    const autoSku = suffix ? `${baseSku}-${suffix}` : `${baseSku}-${String(index + 1).padStart(2, "0")}`;
    if (prev) {
      return {
        ...prev,
        options,
        sku: prev.skuEdited ? prev.sku : autoSku,
      };
    }
    return {
      key,
      options,
      sku: autoSku,
      skuEdited: false,
      priceMajor: "0",
      lowStockThreshold: "",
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

export type RenderedFieldMatcher = readonly string[] | ((field: string) => boolean);

export interface MapCommerceApiErrorsOptions {
  readonly renderedFields?: RenderedFieldMatcher;
  readonly variantSkus?: readonly string[];
}

export interface MappedCommerceApiErrors {
  readonly formError: string | null;
  readonly fieldErrors: Record<string, string>;
  readonly isUnauthorized: boolean;
}

function matchesRenderedField(field: string, matcher?: RenderedFieldMatcher): boolean {
  if (!matcher) return false;
  if (typeof matcher === "function") return matcher(field);
  for (const pattern of matcher) {
    if (pattern === field) return true;
    if (!pattern.includes("*")) continue;
    const escaped = pattern
      .split(".")
      .map((seg, idx, arr) => {
        if (seg === "*") {
          return idx === arr.length - 1 ? ".+" : "[^.]+";
        }
        return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join("\\.");
    if (new RegExp(`^${escaped}$`).test(field)) return true;
  }
  return false;
}

function findSkuMatchInMessage(
  message: string,
  variantSkus?: readonly string[]
): { readonly sku: string; readonly index: number } | null {
  if (!message || !variantSkus || variantSkus.length === 0) return null;
  const lowerMsg = message.toLowerCase();
  const candidates = variantSkus
    .map((sku, index) => ({ sku: sku.trim(), index }))
    .filter((item) => item.sku.length > 0)
    .sort((a, b) => b.sku.length - a.sku.length);
  for (const candidate of candidates) {
    if (lowerMsg.includes(candidate.sku.toLowerCase())) {
      return candidate;
    }
  }
  return null;
}

function extractSkuFromText(text: string): string | null {
  const quoted = /["']([A-Za-z0-9][A-Za-z0-9._-]*)["']/.exec(text);
  return quoted?.[1] ?? null;
}

function formatSkuTakenText(sku: string | null, rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (sku && !trimmed.toLowerCase().includes(sku.toLowerCase())) {
    return `SKU "${sku}" is already in use.`;
  }
  if (/^(duplicate\s+sku|sku\s+taken)$/i.test(trimmed)) {
    return sku ? `SKU "${sku}" is already in use.` : "That SKU is already in use.";
  }
  return trimmed || (sku ? `SKU "${sku}" is already in use.` : "That SKU is already in use.");
}

function formatKnownDetailMessage(code: string, message: string, skuHint: string | null): string {
  if (code === "SKU_TAKEN" || code === "DUPLICATE_SKU") {
    return formatSkuTakenText(skuHint ?? extractSkuFromText(message), message);
  }
  if (code === "INSUFFICIENT_STOCK") {
    if (/^insufficient\s+stock\.?$/i.test(message.trim())) {
      return "Not enough stock available for this item.";
    }
  }
  return message;
}

function formatKnownTopLevelMessage(error: ApiError, variantSkus?: readonly string[]): string {
  if (error.code === "SKU_TAKEN" || error.code === "DUPLICATE_SKU") {
    const matched = findSkuMatchInMessage(error.message, variantSkus);
    const sku = matched?.sku ?? extractSkuFromText(error.message);
    return formatSkuTakenText(sku, error.message);
  }
  if (error.code === "INSUFFICIENT_STOCK" && /^insufficient\s+stock\.?$/i.test(error.message.trim())) {
    return "Not enough stock available for one or more items.";
  }
  return error.message;
}

export function mapCommerceApiErrors(
  error: unknown,
  fallback: string,
  options?: MapCommerceApiErrorsOptions
): MappedCommerceApiErrors {
  if (error === null || error === undefined) {
    return { formError: null, fieldErrors: {}, isUnauthorized: false };
  }
  if (!isApiError(error)) {
    return {
      formError: error instanceof Error && error.message ? error.message : fallback,
      fieldErrors: {},
      isUnauthorized: false,
    };
  }
  if (error.status === 401) {
    return { formError: null, fieldErrors: {}, isUnauthorized: true };
  }

  const isSkuConflict = error.code === "SKU_TAKEN" || error.code === "DUPLICATE_SKU";
  const fieldErrors: Record<string, string> = {};
  const unplacedMessages: string[] = [];
  let placedCount = 0;

  for (const detail of error.details) {
    let targetField = detail.field;
    const skuMatch = isSkuConflict
      ? findSkuMatchInMessage(detail.message, options?.variantSkus) ??
        findSkuMatchInMessage(error.message, options?.variantSkus)
      : null;

    if (
      isSkuConflict &&
      (!targetField || !matchesRenderedField(targetField, options?.renderedFields)) &&
      skuMatch
    ) {
      const candidateField = `variants.${skuMatch.index}.sku`;
      if (matchesRenderedField(candidateField, options?.renderedFields)) {
        targetField = candidateField;
      }
    }

    const detailMessage = formatKnownDetailMessage(
      error.code,
      detail.message,
      skuMatch?.sku ?? null
    );

    if (targetField && matchesRenderedField(targetField, options?.renderedFields)) {
      if (!fieldErrors[targetField]) {
        fieldErrors[targetField] = detailMessage;
      }
      placedCount += 1;
    } else if (detailMessage) {
      unplacedMessages.push(detailMessage);
    }
  }

  if (error.details.length === 0 && isSkuConflict && options?.variantSkus) {
    const skuMatch = findSkuMatchInMessage(error.message, options.variantSkus);
    if (skuMatch) {
      const candidateField = `variants.${skuMatch.index}.sku`;
      if (matchesRenderedField(candidateField, options.renderedFields)) {
        fieldErrors[candidateField] = formatSkuTakenText(skuMatch.sku, error.message);
        placedCount = 1;
      }
    }
  }

  const allDetailsPlaced =
    (error.details.length > 0 && unplacedMessages.length === 0) ||
    (error.details.length === 0 && placedCount > 0);

  if (allDetailsPlaced) {
    return { formError: null, fieldErrors, isUnauthorized: false };
  }

  const baseMessage = formatKnownTopLevelMessage(error, options?.variantSkus) || fallback;
  const uniqueUnplaced: string[] = [];
  const baseLower = baseMessage.toLowerCase();
  for (const msg of unplacedMessages) {
    if (!baseLower.includes(msg.toLowerCase()) && !uniqueUnplaced.includes(msg)) {
      uniqueUnplaced.push(msg);
    }
  }

  return {
    formError: uniqueUnplaced.length > 0 ? `${baseMessage}: ${uniqueUnplaced.join(" · ")}` : baseMessage,
    fieldErrors,
    isUnauthorized: false,
  };
}

/** A blank threshold is left out of the request, so Qrew applies the office default. */
export function parseLowStockInput(
  input: string
): { readonly ok: true; readonly value: number | undefined } | { readonly ok: false } {
  const trimmed = input.trim();
  if (trimmed === "") return { ok: true, value: undefined };
  const value = Number(trimmed);
  return Number.isInteger(value) && value >= 0 ? { ok: true, value } : { ok: false };
}
