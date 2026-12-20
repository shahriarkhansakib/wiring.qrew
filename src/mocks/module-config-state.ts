import {
  ACTIVE_OFFICE_MODULE_KEYS,
  InventoryModuleSettingsSchema,
  OrdersModuleSettingsSchema,
  type InventoryModuleSettings,
  type ModuleLabelsInput,
  type OfficeEffectiveLabelsDto,
  type OfficeModuleConfigDto,
  type OfficeModuleKey,
  type OrdersModuleSettings,
  type TenantLabelsDto,
  type TenantLabelsInput,
  type UpdateOfficeModuleConfigRequest,
  type UpdateTenantLabelsRequest,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import {
  DEFAULT_INVENTORY_SETTINGS,
  DEFAULT_ORDERS_SETTINGS,
  getDefaultModuleSettings,
  getModuleCustomFieldEntities,
  resolveEffectiveModuleLabels,
  resolveEffectiveTenantLabels,
} from "@/lib/module-labels";
import { SEED_IDS } from "@/lib/seed-ids";

interface TenantLabelsRecord {
  version: number;
  labels: TenantLabelsInput;
  updatedAt: string;
}

interface OfficeModuleConfigRecord {
  version: number;
  labels: ModuleLabelsInput;
  settings: Record<string, unknown>;
  updatedAt: string;
}

interface StoreModuleConfigState {
  tenantLabels: Map<string, TenantLabelsRecord>;
  officeModuleConfigs: Map<string, OfficeModuleConfigRecord>;
}

const DEFAULT_UPDATED_AT = "2026-03-01T10:00:00.000Z";
const STATE_BY_DB = new WeakMap<DataStore, StoreModuleConfigState>();

function getStoreState(db: DataStore): StoreModuleConfigState {
  let state = STATE_BY_DB.get(db);
  if (!state) {
    state = {
      tenantLabels: new Map(),
      officeModuleConfigs: new Map(),
    };
    STATE_BY_DB.set(db, state);
  }
  return state;
}

function moduleConfigKey(tenantId: string, officeId: string, moduleKey: OfficeModuleKey): string {
  return `${tenantId}:${officeId}:${moduleKey}`;
}

function getOrSeedTenantLabelsRecord(db: DataStore, tenantId: string): TenantLabelsRecord {
  const { tenantLabels } = getStoreState(db);
  let record = tenantLabels.get(tenantId);
  if (!record) {
    record = {
      version: 1,
      labels: {},
      updatedAt: DEFAULT_UPDATED_AT,
    };
    tenantLabels.set(tenantId, record);
  }
  return record;
}

function getOrSeedOfficeModuleConfigRecord(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey
): OfficeModuleConfigRecord {
  const { officeModuleConfigs } = getStoreState(db);
  const key = moduleConfigKey(tenantId, officeId, moduleKey);
  let record = officeModuleConfigs.get(key);
  if (!record) {
    let settings = getDefaultModuleSettings(moduleKey);
    if (officeId === SEED_IDS.office.chittagong && moduleKey === "orders") {
      settings = { ...DEFAULT_ORDERS_SETTINGS, defaultDeliveryFeeMinor: 5000 };
    } else if (officeId === SEED_IDS.office.chittagong && moduleKey === "inventory") {
      settings = { ...DEFAULT_INVENTORY_SETTINGS };
    }
    record = {
      version: 1,
      labels: {},
      settings,
      updatedAt: DEFAULT_UPDATED_AT,
    };
    officeModuleConfigs.set(key, record);
  }
  return record;
}

function cleanInputLabels<T extends Record<string, unknown>>(input: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (typeof v === "string") {
      const trimmed = v.trim();
      if (trimmed.length > 0) out[k] = trimmed;
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      const nested = cleanInputLabels(v as Record<string, unknown>);
      if (Object.keys(nested).length > 0) out[k] = nested;
    }
  }
  return out as T;
}

export function getTenantLabelsState(db: DataStore, tenantId: string): TenantLabelsDto {
  const record = getOrSeedTenantLabelsRecord(db, tenantId);
  return {
    tenantId,
    version: record.version,
    labels: { ...record.labels },
    effectiveLabels: resolveEffectiveTenantLabels(record.labels),
    updatedAt: record.updatedAt,
  };
}

export type ModuleConfigMutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 409 | 422;
      code: "CONFIG_VERSION_CONFLICT" | "VALIDATION_ERROR";
      message: string;
      details: Array<{ field: string; message: string }>;
    };

export function updateTenantLabelsState(
  db: DataStore,
  tenantId: string,
  body: UpdateTenantLabelsRequest
): ModuleConfigMutationResult<TenantLabelsDto> {
  const record = getOrSeedTenantLabelsRecord(db, tenantId);
  if (body.expectedVersion !== record.version) {
    return {
      ok: false,
      status: 409,
      code: "CONFIG_VERSION_CONFLICT",
      message: `Labels were updated by another session (expected version ${body.expectedVersion}, current version ${record.version}).`,
      details: [{ field: "expectedVersion", message: `Current version is ${record.version}` }],
    };
  }

  record.version += 1;
  record.labels = cleanInputLabels(body.labels);
  record.updatedAt = new Date().toISOString();

  return {
    ok: true,
    data: getTenantLabelsState(db, tenantId),
  };
}

export function getOfficeModuleConfigState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey
): OfficeModuleConfigDto {
  const tenantLabels = getTenantLabelsState(db, tenantId).effectiveLabels;
  const record = getOrSeedOfficeModuleConfigRecord(db, tenantId, officeId, moduleKey);
  return {
    tenantId,
    officeId,
    moduleKey,
    version: record.version,
    labels: { ...record.labels },
    effectiveLabels: resolveEffectiveModuleLabels(moduleKey, record.labels, tenantLabels),
    settings: { ...record.settings },
    customFieldEntities: [...getModuleCustomFieldEntities(moduleKey)],
    updatedAt: record.updatedAt,
  };
}

function validateModuleSettings(
  moduleKey: OfficeModuleKey,
  rawSettings: Record<string, unknown>
):
  | { ok: true; settings: Record<string, unknown> }
  | {
      ok: false;
      details: Array<{ field: string; message: string }>;
      message: string;
    } {
  if (moduleKey === "orders") {
    const parsed = OrdersModuleSettingsSchema.safeParse(rawSettings);
    if (!parsed.success) {
      return {
        ok: false,
        message: "Invalid orders settings",
        details: parsed.error.issues.map((issue) => ({
          field: `settings.${issue.path.join(".") || "orders"}`,
          message: issue.message,
        })),
      };
    }
    const settings: OrdersModuleSettings = parsed.data;
    return { ok: true, settings };
  }
  if (moduleKey === "inventory") {
    const parsed = InventoryModuleSettingsSchema.safeParse(rawSettings);
    if (!parsed.success) {
      return {
        ok: false,
        message: "Invalid inventory settings",
        details: parsed.error.issues.map((issue) => ({
          field: `settings.${issue.path.join(".") || "inventory"}`,
          message: issue.message,
        })),
      };
    }
    const settings: InventoryModuleSettings = parsed.data;
    return { ok: true, settings };
  }

  if (Object.keys(rawSettings).length > 0) {
    return {
      ok: false,
      message: `Module "${moduleKey}" does not accept module-specific settings`,
      details: [{ field: "settings", message: "No settings are supported for this module" }],
    };
  }
  return { ok: true, settings: {} };
}

export function updateOfficeModuleConfigState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey,
  body: UpdateOfficeModuleConfigRequest
): ModuleConfigMutationResult<OfficeModuleConfigDto> {
  const record = getOrSeedOfficeModuleConfigRecord(db, tenantId, officeId, moduleKey);
  if (body.expectedVersion !== record.version) {
    return {
      ok: false,
      status: 409,
      code: "CONFIG_VERSION_CONFLICT",
      message: `Module configuration was updated by another session (expected version ${body.expectedVersion}, current version ${record.version}).`,
      details: [{ field: "expectedVersion", message: `Current version is ${record.version}` }],
    };
  }

  let nextSettings = record.settings;
  if (body.settings !== undefined) {
    const validated = validateModuleSettings(moduleKey, body.settings);
    if (!validated.ok) {
      return {
        ok: false,
        status: 422,
        code: "VALIDATION_ERROR",
        message: validated.message,
        details: validated.details,
      };
    }
    nextSettings = validated.settings;
  }

  record.version += 1;
  if (body.labels !== undefined) {
    record.labels = cleanInputLabels(body.labels);
  }
  record.settings = nextSettings;
  record.updatedAt = new Date().toISOString();

  return {
    ok: true,
    data: getOfficeModuleConfigState(db, tenantId, officeId, moduleKey),
  };
}

export function getOfficeEffectiveLabelsState(
  db: DataStore,
  tenantId: string,
  officeId: string
): OfficeEffectiveLabelsDto {
  const tenantLabels = getTenantLabelsState(db, tenantId).effectiveLabels;
  const moduleLabels = {} as OfficeEffectiveLabelsDto["moduleLabels"];
  for (const moduleKey of ACTIVE_OFFICE_MODULE_KEYS) {
    const record = getOrSeedOfficeModuleConfigRecord(db, tenantId, officeId, moduleKey);
    moduleLabels[moduleKey] = resolveEffectiveModuleLabels(moduleKey, record.labels, tenantLabels);
  }
  return {
    tenantId,
    officeId,
    tenantLabels,
    moduleLabels,
  };
}
