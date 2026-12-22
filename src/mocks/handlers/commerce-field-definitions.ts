import { HttpResponse, http } from "msw";
import {
  CreateFieldDefinitionRequestSchema,
  ListFieldDefinitionsQuerySchema,
  UpdateFieldDefinitionRequestSchema,
  UuidV7Schema,
  type CustomFieldEntity,
  type CustomFieldType,
  type OfficeModuleKey,
  type FieldDefinitionDto,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { getCommerceOfficeState } from "../commerce-products-state";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";
import { getEnabledOfficeModuleKeys } from "../office-modules-state";

const OFFICE_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";
const FIELDS_PATH = `${OFFICE_BASE}/field-definitions`;
const FIELD_PATH = `${FIELDS_PATH}/:fieldId`;
const FIELD_RETIRE_PATH = `${FIELD_PATH}/retire`;

/** Fields follow their entity's module (Qrew `CUSTOM_FIELD_ENTITY_MODULES`). */
const ENTITY_MODULES: Readonly<Record<CustomFieldEntity, OfficeModuleKey>> = {
  product: "products",
  variant: "products",
  customer: "clients",
  file: "ops_files",
};

function usableEntity(tenantId: string, officeId: string) {
  const enabled = getEnabledOfficeModuleKeys(getMockDb(), tenantId, officeId);
  return (entity: CustomFieldEntity) => enabled.includes(ENTITY_MODULES[entity]);
}

const moduleDisabled = () =>
  errorResponse(403, "MODULE_DISABLED", "The module of this field's records is not enabled");

function isSelectType(type: CustomFieldType): boolean {
  return type === "select" || type === "multiselect";
}

function validateOptionsForType(type: CustomFieldType, options: readonly string[] | undefined) {
  if (isSelectType(type)) {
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

function parseFieldId(raw: unknown) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid field definition id", [
        { field: "fieldId", message: "Expected a UUIDv7 field definition id" },
      ]),
    };
  }
  return { id: parsed.data };
}

export const commerceFieldDefinitionHandlers = [
  http.get(FIELDS_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const url = new URL(request.url);
    const parsedQuery = ListFieldDefinitionsQuerySchema.safeParse({
      entity: url.searchParams.get("entity") ?? undefined,
    });
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const usable = usableEntity(resolved.tenantId, resolved.officeRecord.id);
    const asked = parsedQuery.data.entity;
    if (asked ? !usable(asked) : !(Object.keys(ENTITY_MODULES) as CustomFieldEntity[]).some(usable)) {
      return moduleDisabled();
    }

    if (currentMockControls().empty) {
      return HttpResponse.json([]);
    }

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const items = state.fieldDefinitions
      .filter(
        (d) =>
          d.retiredAt === null &&
          usable(d.entity) &&
          (!parsedQuery.data.entity || d.entity === parsedQuery.data.entity)
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return HttpResponse.json(items);
  }),

  http.post(FIELDS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = CreateFieldDefinitionRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const optionsError = validateOptionsForType(parsed.data.type, parsed.data.options);
    if (optionsError) return optionsError;
    if (!usableEntity(resolved.tenantId, resolved.officeRecord.id)(parsed.data.entity)) {
      return moduleDisabled();
    }

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const duplicate = state.fieldDefinitions.find(
      (d) => d.retiredAt === null && d.entity === parsed.data.entity && d.key === parsed.data.key
    );
    if (duplicate) {
      return errorResponse(
        409,
        "DUPLICATE_KEY",
        `An active ${parsed.data.entity} field with key "${parsed.data.key}" already exists`,
        [{ field: "key", message: `Key "${parsed.data.key}" is already in use` }]
      );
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
      options: isSelectType(parsed.data.type) ? [...(parsed.data.options ?? [])] : [],
      sortOrder: parsed.data.sortOrder,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    };

    state.fieldDefinitions.push(created);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch(FIELD_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const fieldIdResult = parseFieldId(params.fieldId);
    if ("response" in fieldIdResult) return fieldIdResult.response;

    const bodyResult = await parseJsonBody(request);
    if ("response" in bodyResult) return bodyResult.response;

    const parsed = UpdateFieldDefinitionRequestSchema.safeParse(bodyResult.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const existing = state.fieldDefinitions.find((d) => d.id === fieldIdResult.id);
    if (!existing) {
      return errorResponse(404, "FIELD_DEFINITION_NOT_FOUND", "Field definition not found");
    }
    if (!usableEntity(resolved.tenantId, resolved.officeRecord.id)(existing.entity)) {
      return moduleDisabled();
    }
    if (existing.retiredAt !== null) {
      return errorResponse(
        409,
        "FIELD_DEFINITION_RETIRED",
        "Retired field definitions cannot be updated"
      );
    }

    if (parsed.data.options !== undefined) {
      const optionsError = validateOptionsForType(existing.type, parsed.data.options);
      if (optionsError) return optionsError;
    }

    if (parsed.data.label !== undefined) existing.label = parsed.data.label;
    if (parsed.data.required !== undefined) existing.required = parsed.data.required;
    if (parsed.data.options !== undefined) {
      existing.options = isSelectType(existing.type) ? [...parsed.data.options] : [];
    }
    if (parsed.data.sortOrder !== undefined) existing.sortOrder = parsed.data.sortOrder;
    existing.updatedAt = new Date().toISOString();

    notifyMockDbChanged();
    return HttpResponse.json(existing);
  }),

  http.post(FIELD_RETIRE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const fieldIdResult = parseFieldId(params.fieldId);
    if ("response" in fieldIdResult) return fieldIdResult.response;

    const state = getCommerceOfficeState(db, resolved.tenantId, resolved.officeRecord.id);
    const existing = state.fieldDefinitions.find((d) => d.id === fieldIdResult.id);
    if (!existing) {
      return errorResponse(404, "FIELD_DEFINITION_NOT_FOUND", "Field definition not found");
    }
    if (!usableEntity(resolved.tenantId, resolved.officeRecord.id)(existing.entity)) {
      return moduleDisabled();
    }
    if (existing.retiredAt !== null) {
      return errorResponse(
        409,
        "FIELD_DEFINITION_RETIRED",
        "Field definition is already retired"
      );
    }

    const now = new Date().toISOString();
    existing.retiredAt = now;
    existing.updatedAt = now;

    notifyMockDbChanged();
    return HttpResponse.json(existing);
  }),
];
