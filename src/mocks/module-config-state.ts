import {
  ACTIVE_OFFICE_MODULE_KEYS,
  MODULE_CONFIG_SCHEMAS,
  resolveEffectiveOfficeLabels,
  resolveStructureTerms,
  resolveTenantLabels,
  WalletsControlsSchema,
  type EffectiveOfficeLabelsDto,
  type OfficeModuleConfigDto,
  type OfficeModuleKey,
  type TenantInterfaceLabelsDto,
  type TenantLabelsDto,
  type TenantLabelsMap,
  type TenantTerms,
  type UpdateOfficeModuleConfigRequest,
  type UpdateTenantLabelsRequest,
  type WalletsControls,
  type WalletsModuleConfig,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";

interface TenantLabelsRecord {
  version: number;
  labels: TenantLabelsMap;
  terms: TenantTerms;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface OfficeModuleConfigRecord {
  version: number;
  config: Record<string, unknown>;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface StoreModuleConfigState {
  tenantLabels: Map<string, TenantLabelsRecord>;
  officeModuleConfigs: Map<string, OfficeModuleConfigRecord>;
}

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
    record = { version: 0, labels: {}, terms: {}, updatedAt: null, updatedBy: null };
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
    record = { version: 0, config: {}, updatedAt: null, updatedBy: null };
    officeModuleConfigs.set(key, record);
  }
  return record;
}

function stripEmptyStrings<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === "string") {
      const trimmed = v.trim();
      if (trimmed.length > 0) out[k] = trimmed;
    } else if (v && typeof v === "object" && !Array.isArray(v)) {
      const nested = stripEmptyStrings(v as Record<string, unknown>);
      if (Object.keys(nested).length > 0) out[k] = nested;
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export type ModuleConfigMutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 403 | 409 | 422;
      code: "CONFIG_VERSION_CONFLICT" | "SETTING_PLATFORM_ONLY" | "VALIDATION_ERROR";
      message: string;
      details: Array<{ field: string; message: string }>;
    };

export function getTenantLabelsState(db: DataStore, tenantId: string): TenantLabelsDto {
  const record = getOrSeedTenantLabelsRecord(db, tenantId);
  return {
    tenantId,
    labels: { ...record.labels },
    terms: { ...record.terms },
    version: record.version,
    updatedAt: record.updatedAt,
    updatedBy: record.updatedBy,
  };
}

export function getTenantInterfaceLabelsState(
  db: DataStore,
  tenantId: string
): TenantInterfaceLabelsDto {
  const record = getOrSeedTenantLabelsRecord(db, tenantId);
  return {
    tenantId,
    labels: resolveTenantLabels({
      tenantLabels: record.labels as Readonly<
        Record<string, Readonly<Record<string, string>> | undefined>
      >,
    }),
    terms: resolveStructureTerms(record.terms),
  };
}

export function updateTenantLabelsState(
  db: DataStore,
  tenantId: string,
  body: UpdateTenantLabelsRequest,
  actorUserId: string
): ModuleConfigMutationResult<TenantLabelsDto> {
  const record = getOrSeedTenantLabelsRecord(db, tenantId);
  if (body.expectedVersion !== record.version) {
    return {
      ok: false,
      status: 409,
      code: "CONFIG_VERSION_CONFLICT",
      message: `Configuration was modified by another request; reload and try again (current version ${record.version}).`,
      details: [{ field: "expectedVersion", message: `Current version is ${record.version}` }],
    };
  }

  record.version += 1;
  record.labels = stripEmptyStrings(body.labels);
  if (body.terms !== undefined) {
    record.terms = stripEmptyStrings(body.terms);
  }
  record.updatedAt = new Date().toISOString();
  record.updatedBy = actorUserId;

  return { ok: true, data: getTenantLabelsState(db, tenantId) };
}

export function getOfficeModuleConfigState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey
): OfficeModuleConfigDto {
  const record = getOrSeedOfficeModuleConfigRecord(db, tenantId, officeId, moduleKey);
  return {
    tenantId,
    officeId,
    moduleKey,
    config: { ...record.config },
    version: record.version,
    updatedAt: record.updatedAt,
    updatedBy: record.updatedBy,
  };
}

export function updateOfficeModuleConfigState(
  db: DataStore,
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey,
  body: UpdateOfficeModuleConfigRequest,
  actorUserId: string,
  byPlatform: boolean
): ModuleConfigMutationResult<OfficeModuleConfigDto> {
  const parsed = MODULE_CONFIG_SCHEMAS[moduleKey].safeParse(body.config);
  if (!parsed.success) {
    return {
      ok: false,
      status: 422,
      code: "VALIDATION_ERROR",
      message: `Invalid configuration for module "${moduleKey}"`,
      details: parsed.error.issues.map((issue) => ({
        field: `config${issue.path.length > 0 ? `.${issue.path.join(".")}` : ""}`,
        message: issue.message,
      })),
    };
  }

  const record = getOrSeedOfficeModuleConfigRecord(db, tenantId, officeId, moduleKey);
  if (body.expectedVersion !== record.version) {
    return {
      ok: false,
      status: 409,
      code: "CONFIG_VERSION_CONFLICT",
      message: `Configuration was modified by another request; reload and try again (current version ${record.version}).`,
      details: [{ field: "expectedVersion", message: `Current version is ${record.version}` }],
    };
  }

  // The money switches belong to the platform: left out they stay, changed by a client they refuse.
  const next = stripEmptyStrings(parsed.data as Record<string, unknown>);
  if (moduleKey === "wallets") {
    const stored = (record.config.controls ?? {}) as WalletsControls;
    const sent = (parsed.data as WalletsModuleConfig).controls;
    const changed = Object.keys(WalletsControlsSchema.shape).some((key) => {
      const name = key as keyof WalletsControls;
      return (sent?.[name] ?? false) !== (stored[name] ?? false);
    });
    if (sent && changed && !byPlatform) {
      return {
        ok: false,
        status: 403,
        code: "SETTING_PLATFORM_ONLY",
        message: "Only the Qrew team can change this setting",
        details: [],
      };
    }
    if (!sent && record.config.controls) next.controls = record.config.controls;
  }

  record.version += 1;
  record.config = next;
  record.updatedAt = new Date().toISOString();
  record.updatedBy = actorUserId;

  return { ok: true, data: getOfficeModuleConfigState(db, tenantId, officeId, moduleKey) };
}

export function getOfficeEffectiveLabelsState(
  db: DataStore,
  tenantId: string,
  officeId: string
): EffectiveOfficeLabelsDto {
  const tenantRecord = getOrSeedTenantLabelsRecord(db, tenantId);
  const officeLabelsByModule: Record<string, Record<string, string> | undefined> = {};
  for (const moduleKey of ACTIVE_OFFICE_MODULE_KEYS) {
    const rec = getOrSeedOfficeModuleConfigRecord(db, tenantId, officeId, moduleKey);
    const labels = rec.config.labels;
    if (labels && typeof labels === "object" && !Array.isArray(labels)) {
      officeLabelsByModule[moduleKey] = labels as Record<string, string>;
    }
  }
  return {
    tenantId,
    officeId,
    labels: resolveEffectiveOfficeLabels({
      officeLabelsByModule,
    }),
    terms: resolveStructureTerms(tenantRecord.terms),
  };
}
