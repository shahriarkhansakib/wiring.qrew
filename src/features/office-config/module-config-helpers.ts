import { isApiError } from "@/api";
import { validateNumberFormatValue } from "@/components/number-format";
import {
  MODULE_LABEL_DEFAULTS,
  NUMBER_RESET_PERIODS,
  type NumberResetPeriod,
  type OfficeModuleConfigDto,
  type OfficeModuleKey,
} from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import {
  DEFAULT_INVENTORY_CONFIG,
  DEFAULT_ORDERS_CONFIG,
  MODULE_NUMBERING_DEFAULTS,
  ORDER_STATUS_KEYS,
} from "@/lib/module-labels";
import { diffMoneyRules, moneyRulesChanged, readMoneyRules, type MoneyRulesDraft } from "./money-rules";

export interface ModuleConfigFormDraft {
  readonly navLabel: string;
  readonly singular: string;
  readonly plural: string;
  readonly statusLabels: Record<string, string>;
  readonly numberPrefix: string;
  readonly numberingFormat: string;
  readonly numberingPrefix: string;
  readonly numberingResetPeriod: NumberResetPeriod;
  readonly defaultDeliveryFeeInput: string;
  readonly defaultLowStockThreshold: string;
  readonly moneyRules: MoneyRulesDraft;
}

export interface ModuleConfigDiffItem {
  readonly field: string;
  readonly serverValue: string;
}

export function formatStatusKeyLabel(statusKey: string): string {
  const short = statusKey.startsWith("status.") ? statusKey.slice("status.".length) : statusKey;
  if (!short) return "";
  return short.charAt(0).toUpperCase() + short.slice(1).replace(/_/g, " ");
}

function readConfigLabels(dto: OfficeModuleConfigDto): Record<string, string> {
  const raw = dto.config.labels;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, string>;
}

function readOrdersNumberingPrefix(dto: OfficeModuleConfigDto): string {
  const raw = dto.config.numbering;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const prefix = (raw as Record<string, unknown>).prefix;
    if (typeof prefix === "string") return prefix;
  }
  return DEFAULT_ORDERS_CONFIG.numbering?.prefix ?? "ORD-";
}

function readModuleNumbering(dto: OfficeModuleConfigDto): {
  readonly format: string;
  readonly prefix: string;
  readonly resetPeriod: NumberResetPeriod;
} {
  const raw = dto.config.numbering;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { format: "", prefix: "", resetPeriod: "never" };
  }
  const rec = raw as Record<string, unknown>;
  const format = typeof rec.format === "string" ? rec.format : "";
  const prefix = typeof rec.prefix === "string" ? rec.prefix : "";
  const rawReset = rec.resetPeriod;
  const resetPeriod: NumberResetPeriod =
    typeof rawReset === "string" &&
    (NUMBER_RESET_PERIODS as readonly string[]).includes(rawReset)
      ? (rawReset as NumberResetPeriod)
      : "never";
  return { format, prefix, resetPeriod };
}

export function buildDraftFromConfig(
  dto: OfficeModuleConfigDto,
  currencyExponent: number = 2
): ModuleConfigFormDraft {
  const labels = readConfigLabels(dto);
  const statusLabels: Record<string, string> = {};
  if (dto.moduleKey === "orders") {
    for (const key of ORDER_STATUS_KEYS) {
      statusLabels[key] = labels[key] ?? "";
    }
  }

  const rawPrefix = readOrdersNumberingPrefix(dto);
  const numbering = readModuleNumbering(dto);
  const rawFeeMinor =
    typeof dto.config.defaultDeliveryFeeMinor === "number"
      ? dto.config.defaultDeliveryFeeMinor
      : (DEFAULT_ORDERS_CONFIG.defaultDeliveryFeeMinor ?? 0);

  const factor = Math.pow(10, currencyExponent);
  const feeMajor =
    currencyExponent === 0
      ? String(rawFeeMinor)
      : (rawFeeMinor / factor).toFixed(currencyExponent);

  const rawThreshold =
    typeof dto.config.defaultLowStockThreshold === "number"
      ? dto.config.defaultLowStockThreshold
      : (DEFAULT_INVENTORY_CONFIG.defaultLowStockThreshold ?? 10);

  return {
    navLabel: labels.nav ?? "",
    singular: labels.singular ?? "",
    plural: labels.plural ?? "",
    statusLabels,
    numberPrefix: rawPrefix,
    numberingFormat: numbering.format,
    numberingPrefix: numbering.prefix,
    numberingResetPeriod: numbering.resetPeriod,
    defaultDeliveryFeeInput: feeMajor,
    defaultLowStockThreshold: String(rawThreshold),
    moneyRules: readMoneyRules(dto),
  };
}

export function buildConfigPayload(
  moduleKey: OfficeModuleKey,
  draft: ModuleConfigFormDraft,
  extra?: {
    readonly deliveryFeeMinor?: number;
    readonly lowStockThreshold?: number;
    /** `config.numbering` as loaded: the page edits only `prefix`, so the rest is sent back. */
    readonly storedNumbering?: unknown;
    /** On the platform page: the config as loaded. The money switches are sent only when changed. */
    readonly platformBaseline?: OfficeModuleConfigDto;
  }
): Record<string, unknown> {
  const labels: Record<string, string> = {};
  const nav = draft.navLabel.trim();
  const sing = draft.singular.trim();
  const plur = draft.plural.trim();
  if (nav) labels.nav = nav;
  if (sing) labels.singular = sing;
  if (plur) labels.plural = plur;

  if (moduleKey === "orders") {
    for (const k of ORDER_STATUS_KEYS) {
      const val = (draft.statusLabels[k] ?? "").trim();
      if (val) labels[k] = val;
    }
  }

  const config: Record<string, unknown> = {};
  if (Object.keys(labels).length > 0) {
    config.labels = labels;
  }

  const stored = extra?.storedNumbering;
  const numbering: Record<string, unknown> =
    stored && typeof stored === "object" && !Array.isArray(stored) ? { ...stored } : {};
  if (moduleKey === "orders") {
    const trimmedPrefix = draft.numberPrefix.trim();
    if (trimmedPrefix) numbering.prefix = trimmedPrefix;
    else delete numbering.prefix;
  } else if (MODULE_NUMBERING_DEFAULTS[moduleKey]) {
    const trimmedFormat = draft.numberingFormat.trim();
    const trimmedPrefix = draft.numberingPrefix.trim();
    if (trimmedFormat) numbering.format = trimmedFormat;
    else delete numbering.format;
    if (trimmedPrefix) numbering.prefix = trimmedPrefix;
    else delete numbering.prefix;
    if (draft.numberingResetPeriod !== "never") {
      numbering.resetPeriod = draft.numberingResetPeriod;
    } else {
      delete numbering.resetPeriod;
    }
  }
  if (Object.keys(numbering).length > 0) {
    config.numbering = numbering;
  }

  if (moduleKey === "orders") {
    if (extra?.deliveryFeeMinor !== undefined) {
      config.defaultDeliveryFeeMinor = extra.deliveryFeeMinor;
    }
  } else if (moduleKey === "inventory") {
    if (extra?.lowStockThreshold !== undefined) {
      config.defaultLowStockThreshold = extra.lowStockThreshold;
    }
  }

  const baseline = extra?.platformBaseline;
  if (moduleKey === "wallets" && baseline && moneyRulesChanged(draft.moneyRules, baseline)) {
    config.controls = { ...draft.moneyRules };
  }

  return config;
}

/** Compares a baseline DTO against the latest server DTO after a 409 conflict. */
export function diffModuleConfig(
  baseline: OfficeModuleConfigDto,
  latest: OfficeModuleConfigDto
): ModuleConfigDiffItem[] {
  const diffs: ModuleConfigDiffItem[] = [];
  const defaults = MODULE_LABEL_DEFAULTS[latest.moduleKey] as Readonly<Record<string, string>>;
  const prevLabels = readConfigLabels(baseline);
  const nextLabels = readConfigLabels(latest);

  if ((prevLabels.nav ?? "") !== (nextLabels.nav ?? "")) {
    diffs.push({
      field: "Navigation label",
      serverValue: nextLabels.nav ?? `${defaults.nav} (default)`,
    });
  }
  if ((prevLabels.singular ?? "") !== (nextLabels.singular ?? "")) {
    diffs.push({
      field: "Singular noun",
      serverValue: nextLabels.singular ?? `${defaults.singular ?? defaults.nav} (default)`,
    });
  }
  if ((prevLabels.plural ?? "") !== (nextLabels.plural ?? "")) {
    diffs.push({
      field: "Plural noun",
      serverValue: nextLabels.plural ?? `${defaults.plural ?? defaults.nav} (default)`,
    });
  }

  if (latest.moduleKey === "orders") {
    for (const statusKey of ORDER_STATUS_KEYS) {
      const prevVal = prevLabels[statusKey] ?? "";
      const nextVal = nextLabels[statusKey] ?? "";
      if (prevVal !== nextVal) {
        diffs.push({
          field: `${formatStatusKeyLabel(statusKey)} status label`,
          serverValue: nextVal || `${defaults[statusKey] ?? statusKey} (default)`,
        });
      }
    }

    const prevPrefix = readOrdersNumberingPrefix(baseline);
    const nextPrefix = readOrdersNumberingPrefix(latest);
    if (prevPrefix !== nextPrefix) {
      diffs.push({ field: "Order number prefix", serverValue: nextPrefix || "(none)" });
    }
    if (baseline.config.defaultDeliveryFeeMinor !== latest.config.defaultDeliveryFeeMinor) {
      diffs.push({
        field: "Default delivery fee (minor units)",
        serverValue: String(
          latest.config.defaultDeliveryFeeMinor ?? DEFAULT_ORDERS_CONFIG.defaultDeliveryFeeMinor ?? 0
        ),
      });
    }
  }

  if (
    latest.moduleKey === "inventory" &&
    baseline.config.defaultLowStockThreshold !== latest.config.defaultLowStockThreshold
  ) {
    diffs.push({
      field: "Default low-stock threshold",
      serverValue: String(
        latest.config.defaultLowStockThreshold ??
          DEFAULT_INVENTORY_CONFIG.defaultLowStockThreshold ??
          10
      ),
    });
  }

  if (latest.moduleKey === "wallets") diffs.push(...diffMoneyRules(baseline, latest));

  const numberingMeta = MODULE_NUMBERING_DEFAULTS[latest.moduleKey];
  if (numberingMeta) {
    const prevNum = readModuleNumbering(baseline);
    const nextNum = readModuleNumbering(latest);
    if (prevNum.format !== nextNum.format) {
      diffs.push({
        field: "Number format",
        serverValue: nextNum.format || `${numberingMeta.defaultFormat} (default)`,
      });
    }
    if (prevNum.prefix !== nextNum.prefix) {
      diffs.push({
        field: "Number prefix",
        serverValue: nextNum.prefix || "(none)",
      });
    }
    if (prevNum.resetPeriod !== nextNum.resetPeriod) {
      diffs.push({
        field: "Reset sequence",
        serverValue: nextNum.resetPeriod,
      });
    }
  }

  return diffs;
}

export function mapModuleConfigApiError(
  err: unknown,
  fallback: string
): { formError: string | null; fieldErrors: Record<string, string> } {
  if (!isApiError(err)) {
    return { formError: fallback, fieldErrors: {} };
  }
  const fieldErrors: Record<string, string> = {};
  if (err.status === 422 && err.details.length > 0) {
    for (const detail of err.details) {
      if (detail.field) {
        fieldErrors[detail.field] = detail.message;
      }
    }
    return {
      formError: Object.keys(fieldErrors).length > 0 ? null : err.message || fallback,
      fieldErrors,
    };
  }
  return { formError: err.message || fallback, fieldErrors: {} };
}

export function validateModuleConfigDraft(
  moduleKey: OfficeModuleKey,
  draft: ModuleConfigFormDraft,
  currencyCode: string
): {
  readonly fieldErrors: Record<string, string>;
  readonly deliveryFeeMinor?: number;
  readonly lowStockThreshold?: number;
} {
  const fieldErrors: Record<string, string> = {};
  let deliveryFeeMinor: number | undefined;
  let lowStockThreshold: number | undefined;

  if (moduleKey === "orders") {
    const parsedFee = parseMajorInput(draft.defaultDeliveryFeeInput, currencyCode);
    if (!parsedFee.ok || parsedFee.minor < 0) {
      fieldErrors["config.defaultDeliveryFeeMinor"] = parsedFee.ok
        ? "Enter a valid non-negative delivery fee"
        : parsedFee.message;
    } else {
      deliveryFeeMinor = parsedFee.minor;
    }
  } else if (moduleKey === "inventory") {
    const parsedThreshold = Number(draft.defaultLowStockThreshold.trim());
    if (
      !Number.isInteger(parsedThreshold) ||
      parsedThreshold < 0 ||
      parsedThreshold > 1_000_000
    ) {
      fieldErrors["config.defaultLowStockThreshold"] =
        "Enter a whole number between 0 and 1,000,000";
    } else {
      lowStockThreshold = parsedThreshold;
    }
  } else {
    const numberingMeta = MODULE_NUMBERING_DEFAULTS[moduleKey];
    if (numberingMeta) {
      const numberingErrors = validateNumberFormatValue(
        {
          format: draft.numberingFormat,
          prefix: draft.numberingPrefix,
          resetPeriod: draft.numberingResetPeriod,
        },
        numberingMeta.defaultFormat,
        { allowFileNo: false }
      );
      if (numberingErrors.format) {
        fieldErrors["config.numbering.format"] = numberingErrors.format;
      }
      if (numberingErrors.prefix) {
        fieldErrors["config.numbering.prefix"] = numberingErrors.prefix;
      }
      if (numberingErrors.resetPeriod) {
        fieldErrors["config.numbering.resetPeriod"] = numberingErrors.resetPeriod;
      }
    }
  }

  return { fieldErrors, deliveryFeeMinor, lowStockThreshold };
}
