import { HttpResponse, http } from "msw";
import {
  CreateFieldDefinitionRequestSchema,
  ListFieldDefinitionsQuerySchema,
  OfficeModuleKeySchema,
  UpdateFieldDefinitionRequestSchema,
  UpdateOfficeModuleConfigRequestSchema,
  UpdateTenantLabelsRequestSchema,
  UpdateTenantVocabularyRequestSchema,
  UuidV7Schema,
  type CustomFieldType,
  type FieldDefinitionDto,
  type PermissionKey,
} from "@/contracts";
import { can } from "@/lib/access";
import { uuidV7 } from "@/lib/uuid-v7";
import { getCommerceOfficeState } from "../commerce-products-state";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  getOfficeEffectiveLabelsState,
  getOfficeModuleConfigState,
  getTenantLabelsState,
  getTenantVocabularyState,
  updateOfficeModuleConfigState,
  updateTenantLabelsState,
  updateTenantVocabularyState,
} from "../module-config-state";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";
import { buildAccessSnapshot } from "./access";

const PLATFORM_TENANT_LABELS_PATH = "*/api/v1/platform/tenants/:tenantId/labels";
const OFFICE_LABELS_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/labels";
const OFFICE_MODULE_CONFIG_PATH =
  "*/api/v1/tenants/:tenantId/offices/:officeId/modules/:moduleKey/config";
const PLATFORM_OFFICE_MODULE_CONFIG_PATH =
  "*/api/v1/platform/tenants/:tenantId/offices/:officeId/modules/:moduleKey/config";
const PLATFORM_FIELDS_PATH =
  "*/api/v1/platform/tenants/:tenantId/offices/:officeId/field-definitions";
const PLATFORM_FIELD_PATH = `${PLATFORM_FIELDS_PATH}/:fieldId`;
const PLATFORM_FIELD_RETIRE_PATH = `${PLATFORM_FIELD_PATH}/retire`;
const TENANT_TERMS_PATH = "*/api/v1/tenants/:tenantId/terms";
const PLATFORM_TENANT_TERMS_PATH = "*/api/v1/platform/tenants/:tenantId/terms";

function resolveTenant(db: ReturnType<typeof getMockDb>, rawTenantId: unknown) {
  const parsed = UuidV7Schema.safeParse(rawTenantId);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid tenantId", [
        { field: "tenantId", message: "Expected a UUIDv7 tenantId" },
      ]),
    };
  }
  const tenant = db.data.tenants.find((t) => t.id === parsed.data);
  if (!tenant) {
    return {
      response: errorResponse(404, "TENANT_NOT_FOUND", `Tenant ${parsed.data} not found`),
    };
  }
  return { tenantId: tenant.id };
}

function requirePlatformPermission(db: ReturnType<typeof getMockDb>, permission: PermissionKey) {
  const snapshot = buildAccessSnapshot(db);
  const check = can(snapshot, permission, { type: "platform" });
  if (!check.allowed) {
    return errorResponse(403, "FORBIDDEN", `Missing permission "${permission}"`);
  }
  return null;
}

function parseModuleKey(rawKey: unknown) {
  const parsed = OfficeModuleKeySchema.safeParse(rawKey);
  if (!parsed.success) {
    return {
      response: errorResponse(404, "MODULE_NOT_FOUND", `Unknown module "${String(rawKey)}"`),
    };
  }
  return { moduleKey: parsed.data };
}

function validateFieldOptions(type: CustomFieldType, options: readonly string[] | undefined) {
  const isSelect = type === "select" || type === "multiselect";
  if (isSelect) {
    if (!options || options.length === 0) {
      return errorResponse(422, "VALIDATION_ERROR", "Select fields require at least one option", [
        { field: "options", message: "Provide at least one option for select/multiselect fields" },
      ]);
    }
  } else if (options && options.length > 0) {
    return errorResponse(
      422,
      "VALIDATION_ERROR",
      "Options are only allowed for select and multiselect fields",
      [{ field: "options", message: "Options are not allowed for this field type" }]
    );
  }
  return null;
}

async function handleModuleConfigPut(
  params: Record<string, unknown>,
  request: Request,
  isPlatform: boolean
) {
  const db = getMockDb();
  if (isPlatform) {
    const denied = requirePlatformPermission(db, "platform.office.module.update");
    if (denied) return denied;
  }
  const resolved = resolveTenantAndOffice(db, params);
  if ("response" in resolved) return resolved.response;
  const mod = parseModuleKey(params.moduleKey);
  if ("response" in mod) return mod.response;
  const bodyResult = await parseJsonBody(request);
  if ("response" in bodyResult) return bodyResult.response;
  const parsed = UpdateOfficeModuleConfigRequestSchema.safeParse(bodyResult.body);
  if (!parsed.success) return validationErrorResponse(parsed.error);
  const result = updateOfficeModuleConfigState(
    db,
    resolved.tenantId,
    resolved.officeRecord.id,
    mod.moduleKey,
    parsed.data,
    db.getCurrentUser().id
  );
  if (!result.ok) return errorResponse(result.status, result.code, result.message, result.details);
  notifyMockDbChanged();
  return HttpResponse.json(result.data);
}

export const moduleConfigHandlers = [
  http.get(PLATFORM_TENANT_LABELS_PATH, ({ params }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.tenant.module.read");
    if (denied) return denied;
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(getTenantLabelsState(db, resolved.tenantId));
  }),

  http.put(PLATFORM_TENANT_LABELS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.tenant.module.update");
    if (denied) return denied;
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;
    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;
    const parsed = UpdateTenantLabelsRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const result = updateTenantLabelsState(
      db,
      resolved.tenantId,
      parsed.data,
      db.getCurrentUser().id
    );
    if (!result.ok) return errorResponse(result.status, result.code, result.message, result.details);
    notifyMockDbChanged();
    return HttpResponse.json(result.data);
  }),

  http.get(OFFICE_LABELS_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(
      getOfficeEffectiveLabelsState(db, resolved.tenantId, resolved.officeRecord.id)
    );
  }),

  http.get(OFFICE_MODULE_CONFIG_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const mod = parseModuleKey(params.moduleKey);
    if ("response" in mod) return mod.response;
    return HttpResponse.json(
      getOfficeModuleConfigState(db, resolved.tenantId, resolved.officeRecord.id, mod.moduleKey)
    );
  }),

  http.put(OFFICE_MODULE_CONFIG_PATH, ({ params, request }) =>
    handleModuleConfigPut(params, request, false)
  ),

  http.get(PLATFORM_OFFICE_MODULE_CONFIG_PATH, ({ params }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.office.module.read");
    if (denied) return denied;
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const mod = parseModuleKey(params.moduleKey);
    if ("response" in mod) return mod.response;
    return HttpResponse.json(
      getOfficeModuleConfigState(db, resolved.tenantId, resolved.officeRecord.id, mod.moduleKey)
    );
  }),

  http.put(PLATFORM_OFFICE_MODULE_CONFIG_PATH, ({ params, request }) =>
    handleModuleConfigPut(params, request, true)
  ),

  http.get(PLATFORM_FIELDS_PATH, ({ params, request }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.office.module.read");
    if (denied) return denied;
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const url = new URL(request.url);
    const parsedQuery = ListFieldDefinitionsQuerySchema.safeParse({
      entity: url.searchParams.get("entity") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);
    if (currentMockControls().empty) return HttpResponse.json([]);
    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const items = state.fieldDefinitions
      .filter((d) => d.retiredAt === null && (!parsedQuery.data.entity || d.entity === parsedQuery.data.entity))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return HttpResponse.json(items);
  }),

  http.post(PLATFORM_FIELDS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.office.module.update");
    if (denied) return denied;
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;
    const parsed = CreateFieldDefinitionRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const optionsError = validateFieldOptions(parsed.data.type, parsed.data.options);
    if (optionsError) return optionsError;
    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const duplicate = state.fieldDefinitions.find(
      (d) => d.entity === parsed.data.entity && d.key === parsed.data.key && d.retiredAt === null
    );
    if (duplicate) {
      return errorResponse(409, "DUPLICATE_KEY", `Active field key "${parsed.data.key}" already exists for ${parsed.data.entity}`, [
        { field: "key", message: `Field key "${parsed.data.key}" is already in use` },
      ]);
    }
    const now = new Date().toISOString();
    const created: FieldDefinitionDto = {
      id: uuidV7(),
      tenantId: resolved.tenantId,
      officeId: resolved.officeRecord.id,
      entity: parsed.data.entity,
      key: parsed.data.key,
      label: parsed.data.label,
      type: parsed.data.type,
      required: parsed.data.required,
      options: parsed.data.options ?? [],
      sortOrder: parsed.data.sortOrder,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    };
    state.fieldDefinitions.push(created);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch(PLATFORM_FIELD_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.office.module.update");
    if (denied) return denied;
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const fieldIdParsed = UuidV7Schema.safeParse(params.fieldId);
    if (!fieldIdParsed.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid field definition id", [
        { field: "fieldId", message: "Expected a UUIDv7 field definition id" },
      ]);
    }

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = UpdateFieldDefinitionRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const target = state.fieldDefinitions.find((d) => d.id === fieldIdParsed.data);
    if (!target) {
      return errorResponse(
        404,
        "FIELD_DEFINITION_NOT_FOUND",
        `Field definition ${fieldIdParsed.data} not found`
      );
    }
    if (target.retiredAt !== null) {
      return errorResponse(
        409,
        "FIELD_DEFINITION_RETIRED",
        `Field definition "${target.key}" is retired and cannot be updated`
      );
    }

    if (parsed.data.options !== undefined) {
      const optionsError = validateFieldOptions(target.type, parsed.data.options);
      if (optionsError) return optionsError;
      target.options = parsed.data.options;
    }
    if (parsed.data.label !== undefined) target.label = parsed.data.label;
    if (parsed.data.required !== undefined) target.required = parsed.data.required;
    if (parsed.data.sortOrder !== undefined) target.sortOrder = parsed.data.sortOrder;
    target.updatedAt = new Date().toISOString();

    notifyMockDbChanged();
    return HttpResponse.json(target);
  }),

  http.post(PLATFORM_FIELD_RETIRE_PATH, ({ params }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.office.module.update");
    if (denied) return denied;
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const fieldIdParsed = UuidV7Schema.safeParse(params.fieldId);
    if (!fieldIdParsed.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid field definition id", [
        { field: "fieldId", message: "Expected a UUIDv7 field definition id" },
      ]);
    }

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const target = state.fieldDefinitions.find((d) => d.id === fieldIdParsed.data);
    if (!target) {
      return errorResponse(
        404,
        "FIELD_DEFINITION_NOT_FOUND",
        `Field definition ${fieldIdParsed.data} not found`
      );
    }
    if (target.retiredAt === null) {
      const now = new Date().toISOString();
      target.retiredAt = now;
      target.updatedAt = now;
      notifyMockDbChanged();
    }
    return HttpResponse.json(target);
  }),

  http.get(TENANT_TERMS_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(getTenantVocabularyState(db, resolved.tenantId));
  }),

  http.get(PLATFORM_TENANT_TERMS_PATH, ({ params }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.tenant.module.read");
    if (denied) return denied;
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(getTenantVocabularyState(db, resolved.tenantId));
  }),

  http.put(PLATFORM_TENANT_TERMS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.tenant.module.update");
    if (denied) return denied;
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;
    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;
    const parsed = UpdateTenantVocabularyRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const result = updateTenantVocabularyState(
      db,
      resolved.tenantId,
      parsed.data,
      db.getCurrentUser().id
    );
    if (!result.ok) return errorResponse(result.status, result.code, result.message, result.details);
    notifyMockDbChanged();
    return HttpResponse.json(result.data);
  }),
];
