import {
  ACTIVE_OFFICE_MODULE_KEYS,
  MODULE_CONFIG_SCHEMAS,
  resolveEffectiveOfficeLabels,
  type EffectiveOfficeLabelsDto,
  type OfficeModuleConfigDto,
  type OfficeModuleKey,
  type TenantLabelsDto,
  type TenantLabelsMap,
  type TenantVocabularyDto,
  type TenantVocabularyInput,
  type UpdateOfficeModuleConfigRequest,
  type UpdateTenantLabelsRequest,
  type UpdateTenantVocabularyRequest,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { buildTerms, DEFAULT_TERMS } from "@/lib/terms-core";

interface TenantLabelsRecord {
  version: number;
  labels: TenantLabelsMap;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface OfficeModuleConfigRecord {
  version: number;
  config: Record<string, unknown>;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface TenantVocabularyRecord {
  version: number;
  terms: TenantVocabularyInput;
  updatedAt: string | null;
  updatedBy: string | null;
}

interface StoreModuleConfigState {
  tenantLabels: Map<string, TenantLabelsRecord>;
  officeModuleConfigs: Map<string, OfficeModuleConfigRecord>;
  tenantVocabulary: Map<string, TenantVocabularyRecord>;
}

const STATE_BY_DB = new WeakMap<DataStore, StoreModuleConfigState>();

function getStoreState(db: DataStore): StoreModuleConfigState {
  let state = STATE_BY_DB.get(db);
  if (!state) {
    state = {
      tenantLabels: new Map(),
      officeModuleConfigs: new Map(),
      tenantVocabulary: new Map(),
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
    record = { version: 0, labels: {}, updatedAt: null, updatedBy: null };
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

function getOrSeedTenantVocabularyRecord(db: DataStore, tenantId: string): TenantVocabularyRecord {
  const { tenantVocabulary } = getStoreState(db);
  let record = tenantVocabulary.get(tenantId);
  if (!record) {
    record = { version: 0, terms: {}, updatedAt: null, updatedBy: null };
    tenantVocabulary.set(tenantId, record);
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
      status: 409 | 422;
      code: "CONFIG_VERSION_CONFLICT" | "VALIDATION_ERROR";
      message: string;
      details: Array<{ field: string; message: string }>;
    };

export function getTenantLabelsState(db: DataStore, tenantId: string): TenantLabelsDto {
  const record = getOrSeedTenantLabelsRecord(db, tenantId);
  return {
    tenantId,
    labels: { ...record.labels },
    version: record.version,
    updatedAt: record.updatedAt,
    updatedBy: record.updatedBy,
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
  actorUserId: string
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

  record.version += 1;
  record.config = stripEmptyStrings(parsed.data as Record<string, unknown>);
  record.updatedAt = new Date().toISOString();
  record.updatedBy = actorUserId;

  return { ok: true, data: getOfficeModuleConfigState(db, tenantId, officeId, moduleKey) };
}

export function getOfficeEffectiveLabelsState(
  db: DataStore,
  tenantId: string,
  officeId: string
): EffectiveOfficeLabelsDto {
  const tenantLabels = getOrSeedTenantLabelsRecord(db, tenantId).labels;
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
      tenantLabels: tenantLabels as Readonly<
        Record<string, Readonly<Record<string, string | undefined>> | undefined>
      >,
      officeLabelsByModule,
    }),
  };
}

export function getTenantVocabularyState(db: DataStore, tenantId: string): TenantVocabularyDto {
  const record = getOrSeedTenantVocabularyRecord(db, tenantId);
  const dict = buildTerms(record.terms);
  return {
    tenantId,
    terms: { ...record.terms },
    effectiveTerms: {
      tenant: dict.tenant || DEFAULT_TERMS.tenant,
      tenants: dict.tenants || DEFAULT_TERMS.tenants,
      office: dict.office || DEFAULT_TERMS.office,
      offices: dict.offices || DEFAULT_TERMS.offices,
      member: dict.member || DEFAULT_TERMS.member,
      members: dict.members || DEFAULT_TERMS.members,
    },
    version: record.version,
    updatedAt: record.updatedAt,
    updatedBy: record.updatedBy,
  };
}

export function updateTenantVocabularyState(
  db: DataStore,
  tenantId: string,
  body: UpdateTenantVocabularyRequest,
  actorUserId: string
): ModuleConfigMutationResult<TenantVocabularyDto> {
  const record = getOrSeedTenantVocabularyRecord(db, tenantId);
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
  record.terms = stripEmptyStrings(body.terms);
  record.updatedAt = new Date().toISOString();
  record.updatedBy = actorUserId;

  return { ok: true, data: getTenantVocabularyState(db, tenantId) };
}
