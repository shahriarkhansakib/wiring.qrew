import {
  CurrencyCodeSchema,
  OFFICE_ERROR_CODES,
  type CurrencyCode,
  type OfficeClearableFieldPageId,
  type OfficeConfigWorkspaceDto,
  type OfficeConfigurablePageId,
  type OfficeConfiguredFields,
  type OfficeFacilityConfigDto,
  type OfficePageConfigDto,
  type OfficeRenamedFieldSummary,
  type OfficeWorkspaceConfigDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import type { OfficeWorkspaceConfig } from "@/lib/office-sections-config";
import { errorResponse } from "./http";
import { toOfficeLifecycleStatus } from "./mappers";
import type { OfficeMockState } from "./office-state";

export const ALL_OFFICE_PAGE_IDS: readonly OfficeConfigurablePageId[] = [
  "dashboard",
  "customers",
  "products",
  "inventory",
  "suppliers",
  "orders",
  "staffs",
  "files",
  "financials",
];

export const CLEARABLE_OFFICE_PAGE_IDS = new Set<OfficeConfigurablePageId>([
  "files",
  "customers",
  "staffs",
  "products",
  "suppliers",
  "orders",
]);

function clearFieldKeysFromRecords(
  records: Array<{ fields: OfficeConfiguredFields; updatedAt: string }>,
  fieldKeys: string[],
  timestamp: string
): number {
  let clearedCount = 0;
  for (const record of records) {
    let changed = false;
    for (const key of fieldKeys) {
      if (Object.prototype.hasOwnProperty.call(record.fields, key)) {
        delete record.fields[key];
        changed = true;
      }
    }
    if (changed) {
      record.updatedAt = timestamp;
      clearedCount += 1;
    }
  }
  return clearedCount;
}

export function clearRenamedKeysForPage(
  state: OfficeMockState,
  pageId: OfficeClearableFieldPageId,
  fieldKeys: string[],
  timestamp: string
): number {
  if (fieldKeys.length === 0) return 0;
  if (pageId === "files") {
    return clearFieldKeysFromRecords(state.files, fieldKeys, timestamp);
  }
  if (pageId === "customers") {
    return (
      clearFieldKeysFromRecords(state.clients, fieldKeys, timestamp) +
      clearFieldKeysFromRecords(state.ecommerce.customers, fieldKeys, timestamp)
    );
  }
  if (pageId === "staffs") {
    return clearFieldKeysFromRecords(state.staffs, fieldKeys, timestamp);
  }
  if (pageId === "products") {
    return clearFieldKeysFromRecords(state.ecommerce.products, fieldKeys, timestamp);
  }
  if (pageId === "suppliers") {
    return clearFieldKeysFromRecords(state.ecommerce.suppliers, fieldKeys, timestamp);
  }
  return clearFieldKeysFromRecords(state.ecommerce.orders, fieldKeys, timestamp);
}

export function readPublishedFacility(db: DataStore, officeId: string): OfficeFacilityConfigDto {
  const cfg = db.getOfficeConfig(officeId);
  return {
    code: cfg.code,
    tier: cfg.tier,
    operatingHours: cfg.operatingHours,
    primaryContact: cfg.primaryContact,
  };
}

export function deriveCurrencySymbol(code: CurrencyCode): string {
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

export function syncOfficeCurrency(
  state: OfficeMockState,
  nextCurrency: CurrencyCode,
  timestamp: string
): void {
  state.currency = nextCurrency;
  state.settingsUpdatedAt = timestamp;
  for (const wallet of state.wallets) {
    wallet.currency = nextCurrency;
    wallet.updatedAt = timestamp;
  }
  for (const staff of state.staffs) {
    staff.currency = nextCurrency;
    staff.updatedAt = timestamp;
  }
  for (const file of state.files) {
    file.currency = nextCurrency;
    file.updatedAt = timestamp;
  }
}

export function toStoredWorkspaceConfig(dto: OfficeWorkspaceConfigDto): OfficeWorkspaceConfig {
  return {
    mode: dto.mode,
    currencyCode: dto.currencyCode,
    currencySymbol: deriveCurrencySymbol(dto.currencyCode),
    pages: structuredClone(dto.pages) as OfficeWorkspaceConfig["pages"],
  };
}

function toWorkspaceDto(
  ws: OfficeWorkspaceConfig,
  currencyCode: CurrencyCode
): OfficeWorkspaceConfigDto {
  return {
    mode: ws.mode,
    currencyCode,
    pages: structuredClone(ws.pages) as OfficeWorkspaceConfigDto["pages"],
  };
}

export function buildOfficeConfigWorkspaceDto(
  db: DataStore,
  state: OfficeMockState
): OfficeConfigWorkspaceDto {
  const office = db.getOfficeById(state.officeId);
  const tenant = office ? db.getTenantById(office.tenantId) : null;
  const published = toWorkspaceDto(db.getOfficeWorkspaceConfig(state.officeId), state.currency);
  const facility = readPublishedFacility(db, state.officeId);
  const draft = state.configDraft
    ? toWorkspaceDto(
        state.configDraft,
        CurrencyCodeSchema.parse(state.configDraft.currencyCode)
      )
    : null;
  const facilityDraft = state.configFacilityDraft
    ? structuredClone(state.configFacilityDraft)
    : null;

  return {
    office: {
      id: state.officeId,
      name: office?.name ?? "Office",
      slug: office?.slug ?? "office",
      status: toOfficeLifecycleStatus(office?.status),
    },
    tenant: {
      id: tenant?.id ?? office?.tenantId ?? state.officeId,
      name: tenant?.name ?? "Tenant",
      slug: tenant?.slug ?? "tenant",
    },
    facility,
    facilityDraft,
    published,
    draft,
    status: draft || facilityDraft ? "draft" : "published",
    version: state.configVersion,
    updatedAt: state.configUpdatedAt,
    publishedAt: state.configPublishedAt,
  };
}

export function computeRenamedFieldsByPage(
  published: OfficeWorkspaceConfigDto,
  effective: OfficeWorkspaceConfigDto
): Partial<Record<OfficeConfigurablePageId, OfficeRenamedFieldSummary[]>> {
  const result: Partial<Record<OfficeConfigurablePageId, OfficeRenamedFieldSummary[]>> = {};
  for (const pageId of ALL_OFFICE_PAGE_IDS) {
    const pubFields = published.pages[pageId].fields;
    const effFields = effective.pages[pageId].fields;
    const renamed: OfficeRenamedFieldSummary[] = [];
    for (const field of effFields) {
      const prev = pubFields.find((item) => item.key === field.key);
      if (!prev) continue;
      const oldLabel = prev.label.trim();
      const newLabel = field.label.trim();
      if (oldLabel !== newLabel) {
        renamed.push({ key: field.key, oldLabel, newLabel });
      }
    }
    if (renamed.length > 0) {
      result[pageId] = renamed;
    }
  }
  return result;
}

export function computeChangedPages(
  published: OfficeWorkspaceConfigDto,
  effective: OfficeWorkspaceConfigDto
): OfficeConfigurablePageId[] {
  return ALL_OFFICE_PAGE_IDS.filter(
    (pageId) => JSON.stringify(published.pages[pageId]) !== JSON.stringify(effective.pages[pageId])
  );
}

export interface OfficeConfigWritePatch {
  mode?: OfficeWorkspaceConfigDto["mode"];
  currencyCode?: CurrencyCode;
  facility?: Partial<OfficeFacilityConfigDto>;
  pageVisibility?: Partial<Record<OfficeConfigurablePageId, boolean>>;
  pageId?: OfficeConfigurablePageId;
  page?: OfficePageConfigDto;
}

export function validateOfficeConfigPatch(
  patch: OfficeConfigWritePatch,
  published: OfficeWorkspaceConfigDto,
  requireNonEmpty: boolean
): Response | null {
  const hasFacilityPatch = Boolean(
    patch.facility &&
      (patch.facility.code !== undefined ||
        patch.facility.tier !== undefined ||
        patch.facility.operatingHours !== undefined ||
        patch.facility.primaryContact !== undefined)
  );
  const hasVisibilityPatch = Boolean(
    patch.pageVisibility && Object.keys(patch.pageVisibility).length > 0
  );
  const hasAnyPatch = Boolean(
    patch.mode !== undefined ||
      patch.currencyCode !== undefined ||
      hasFacilityPatch ||
      hasVisibilityPatch ||
      patch.pageId !== undefined ||
      patch.page !== undefined
  );

  if (requireNonEmpty && !hasAnyPatch) {
    return errorResponse(422, OFFICE_ERROR_CODES.validationError, "Validation failed", [
      { field: "body", message: "At least one configuration change is required" },
    ]);
  }

  if ((patch.pageId && !patch.page) || (!patch.pageId && patch.page)) {
    return errorResponse(422, OFFICE_ERROR_CODES.validationError, "Validation failed", [
      {
        field: patch.pageId ? "page" : "pageId",
        message: "pageId and page must be provided together",
      },
    ]);
  }

  if (patch.pageId && patch.page) {
    if (patch.page.id !== patch.pageId) {
      return errorResponse(422, OFFICE_ERROR_CODES.validationError, "Validation failed", [
        { field: "page.id", message: `page.id must match pageId "${patch.pageId}"` },
      ]);
    }

    const seenKeys = new Set<string>();
    for (const field of patch.page.fields) {
      if (seenKeys.has(field.key)) {
        return errorResponse(422, OFFICE_ERROR_CODES.validationError, "Validation failed", [
          { field: "page.fields", message: `Duplicate field key "${field.key}"` },
        ]);
      }
      seenKeys.add(field.key);

      if (!field.isSystem && field.type === "select") {
        const cleanOptions = (field.options ?? []).map((o) => o.trim()).filter(Boolean);
        if (cleanOptions.length === 0) {
          return errorResponse(422, OFFICE_ERROR_CODES.validationError, "Validation failed", [
            {
              field: `page.fields.${field.key}.options`,
              message: `Dropdown field "${field.label}" must have at least one option`,
            },
          ]);
        }
      }
    }

    const nextKeys = new Set(patch.page.fields.map((f) => f.key));
    const removedSystem = published.pages[patch.pageId].fields.find(
      (f) => f.isSystem && !nextKeys.has(f.key)
    );
    if (removedSystem) {
      return errorResponse(
        409,
        OFFICE_ERROR_CODES.configSystemFieldLocked,
        `Built-in system field "${removedSystem.key}" cannot be removed`
      );
    }
  }

  return null;
}

export function applyOfficeConfigPatch(
  baseWs: OfficeWorkspaceConfigDto,
  baseFacility: OfficeFacilityConfigDto,
  patch: OfficeConfigWritePatch
): { workspace: OfficeWorkspaceConfigDto; facility: OfficeFacilityConfigDto } {
  const nextWs = structuredClone(baseWs);
  const nextFacility = structuredClone(baseFacility);

  if (patch.mode !== undefined) nextWs.mode = patch.mode;
  if (patch.currencyCode !== undefined) nextWs.currencyCode = patch.currencyCode;

  if (patch.facility) {
    if (patch.facility.code !== undefined) nextFacility.code = patch.facility.code;
    if (patch.facility.tier !== undefined) nextFacility.tier = patch.facility.tier;
    if (patch.facility.operatingHours !== undefined) {
      nextFacility.operatingHours = patch.facility.operatingHours;
    }
    if (patch.facility.primaryContact !== undefined) {
      nextFacility.primaryContact = patch.facility.primaryContact;
    }
  }

  if (patch.pageVisibility) {
    for (const [key, enabled] of Object.entries(patch.pageVisibility)) {
      if (typeof enabled === "boolean" && key in nextWs.pages) {
        nextWs.pages[key as OfficeConfigurablePageId].enabled = enabled;
      }
    }
  }

  if (patch.pageId && patch.page) {
    nextWs.pages[patch.pageId] = structuredClone(patch.page);
  }

  return { workspace: nextWs, facility: nextFacility };
}
