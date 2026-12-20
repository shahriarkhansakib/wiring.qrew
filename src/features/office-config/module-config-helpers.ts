import { isApiError } from "@/api";
import type {
  ModuleLabelsInput,
  OfficeModuleConfigDto,
  OfficeModuleKey,
} from "@/contracts";
import {
  DEFAULT_INVENTORY_SETTINGS,
  DEFAULT_MODULE_LABELS,
  DEFAULT_ORDERS_SETTINGS,
  MODULE_STATUS_DEFAULTS,
} from "@/lib/module-labels";

export interface ModuleConfigFormDraft {
  readonly navLabel: string;
  readonly singular: string;
  readonly plural: string;
  readonly statusLabels: Record<string, string>;
  readonly numberPrefix: string;
  readonly defaultDeliveryFeeInput: string;
  readonly defaultLowStockThreshold: string;
}

export interface ModuleConfigDiffItem {
  readonly field: string;
  readonly serverValue: string;
}

export function formatStatusKeyLabel(statusKey: string): string {
  if (!statusKey) return "";
  return statusKey.charAt(0).toUpperCase() + statusKey.slice(1).replace(/_/g, " ");
}

export function buildDraftFromConfig(
  dto: OfficeModuleConfigDto,
  currencyExponent: number = 2
): ModuleConfigFormDraft {
  const statusDefaults = MODULE_STATUS_DEFAULTS[dto.moduleKey] ?? {};
  const statusLabels: Record<string, string> = {};
  for (const key of Object.keys(statusDefaults)) {
    statusLabels[key] = dto.labels.statusLabels?.[key] ?? "";
  }

  const rawPrefix =
    typeof dto.settings.numberPrefix === "string"
      ? dto.settings.numberPrefix
      : DEFAULT_ORDERS_SETTINGS.numberPrefix;

  const rawFeeMinor =
    typeof dto.settings.defaultDeliveryFeeMinor === "number"
      ? dto.settings.defaultDeliveryFeeMinor
      : DEFAULT_ORDERS_SETTINGS.defaultDeliveryFeeMinor;

  const factor = Math.pow(10, currencyExponent);
  const feeMajor =
    currencyExponent === 0
      ? String(rawFeeMinor)
      : (rawFeeMinor / factor).toFixed(currencyExponent);

  const rawThreshold =
    typeof dto.settings.defaultLowStockThreshold === "number"
      ? dto.settings.defaultLowStockThreshold
      : DEFAULT_INVENTORY_SETTINGS.defaultLowStockThreshold;

  return {
    navLabel: dto.labels.navLabel ?? "",
    singular: dto.labels.singular ?? "",
    plural: dto.labels.plural ?? "",
    statusLabels,
    numberPrefix: rawPrefix,
    defaultDeliveryFeeInput: feeMajor,
    defaultLowStockThreshold: String(rawThreshold),
  };
}

export function buildLabelsPayload(
  moduleKey: OfficeModuleKey,
  draft: ModuleConfigFormDraft
): ModuleLabelsInput {
  const labels: ModuleLabelsInput = {};
  const nav = draft.navLabel.trim();
  const sing = draft.singular.trim();
  const plur = draft.plural.trim();
  if (nav) labels.navLabel = nav;
  if (sing) labels.singular = sing;
  if (plur) labels.plural = plur;

  const statusKeys = Object.keys(MODULE_STATUS_DEFAULTS[moduleKey] ?? {});
  if (statusKeys.length > 0) {
    const nextStatuses: Record<string, string> = {};
    for (const k of statusKeys) {
      const val = (draft.statusLabels[k] ?? "").trim();
      if (val) nextStatuses[k] = val;
    }
    if (Object.keys(nextStatuses).length > 0) {
      labels.statusLabels = nextStatuses;
    }
  }
  return labels;
}

/** Compares a baseline DTO (when the user started editing) against the latest server DTO after a 409 conflict. */
export function diffModuleConfig(
  baseline: OfficeModuleConfigDto,
  latest: OfficeModuleConfigDto
): ModuleConfigDiffItem[] {
  const diffs: ModuleConfigDiffItem[] = [];
  const defaults = DEFAULT_MODULE_LABELS[latest.moduleKey];

  if ((baseline.labels.navLabel ?? "") !== (latest.labels.navLabel ?? "")) {
    diffs.push({
      field: "Navigation label",
      serverValue: latest.labels.navLabel ?? `${defaults.navLabel} (default)`,
    });
  }
  if ((baseline.labels.singular ?? "") !== (latest.labels.singular ?? "")) {
    diffs.push({
      field: "Singular noun",
      serverValue: latest.labels.singular ?? `${defaults.singular} (default)`,
    });
  }
  if ((baseline.labels.plural ?? "") !== (latest.labels.plural ?? "")) {
    diffs.push({
      field: "Plural noun",
      serverValue: latest.labels.plural ?? `${defaults.plural} (default)`,
    });
  }

  for (const statusKey of Object.keys(MODULE_STATUS_DEFAULTS[latest.moduleKey] ?? {})) {
    const prevVal = baseline.labels.statusLabels?.[statusKey] ?? "";
    const nextVal = latest.labels.statusLabels?.[statusKey] ?? "";
    if (prevVal !== nextVal) {
      diffs.push({
        field: `${formatStatusKeyLabel(statusKey)} status label`,
        serverValue: nextVal || `${MODULE_STATUS_DEFAULTS[latest.moduleKey]?.[statusKey] ?? statusKey} (default)`,
      });
    }
  }

  if (latest.moduleKey === "orders") {
    if (baseline.settings.numberPrefix !== latest.settings.numberPrefix) {
      diffs.push({
        field: "Order number prefix",
        serverValue: String(latest.settings.numberPrefix ?? DEFAULT_ORDERS_SETTINGS.numberPrefix),
      });
    }
    if (baseline.settings.defaultDeliveryFeeMinor !== latest.settings.defaultDeliveryFeeMinor) {
      diffs.push({
        field: "Default delivery fee (minor units)",
        serverValue: String(
          latest.settings.defaultDeliveryFeeMinor ?? DEFAULT_ORDERS_SETTINGS.defaultDeliveryFeeMinor
        ),
      });
    }
  }

  if (latest.moduleKey === "inventory") {
    if (baseline.settings.defaultLowStockThreshold !== latest.settings.defaultLowStockThreshold) {
      diffs.push({
        field: "Default low-stock threshold",
        serverValue: String(
          latest.settings.defaultLowStockThreshold ??
            DEFAULT_INVENTORY_SETTINGS.defaultLowStockThreshold
        ),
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
