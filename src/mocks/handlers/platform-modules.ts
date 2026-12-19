import { HttpResponse, http } from "msw";
import {
  UpdatePlatformOfficeModulesRequestSchema,
  UpdatePlatformTenantModulesRequestSchema,
  UuidV7Schema,
  type PermissionKey,
} from "@/contracts";
import { can } from "@/lib/access";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  getPlatformOfficeModulesState,
  getPlatformTenantModulesState,
  updatePlatformOfficeModulesState,
  updatePlatformTenantModulesState,
} from "../office-modules-state";
import { buildAccessSnapshot } from "./access";

const TENANT_MODULES_PATH = "*/api/v1/platform/tenants/:tenantId/modules";
const OFFICE_MODULES_PATH = "*/api/v1/platform/tenants/:tenantId/offices/:officeId/modules";

function requirePlatformPermission(
  db: ReturnType<typeof getMockDb>,
  permission: PermissionKey
) {
  const snapshot = buildAccessSnapshot(db);
  const check = can(snapshot, permission, { type: "platform" });
  if (!check.allowed) {
    return errorResponse(403, "FORBIDDEN", `Missing permission "${permission}"`);
  }
  return null;
}

export const platformModuleHandlers = [
  http.get(TENANT_MODULES_PATH, ({ params }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.tenant.module.read");
    if (denied) return denied;

    const tenantIdParsed = UuidV7Schema.safeParse(params.tenantId);
    if (!tenantIdParsed.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid tenantId");
    }
    const tenant = db.data.tenants.find((t) => t.id === tenantIdParsed.data);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant ${tenantIdParsed.data} not found`);
    }

    if (currentMockControls().empty) {
      return HttpResponse.json({
        tenantId: tenant.id,
        allowModuleToggle: false,
        granted: [],
      });
    }

    return HttpResponse.json(getPlatformTenantModulesState(db, tenant.id));
  }),

  http.put(TENANT_MODULES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.tenant.module.update");
    if (denied) return denied;

    const tenantIdParsed = UuidV7Schema.safeParse(params.tenantId);
    if (!tenantIdParsed.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid tenantId");
    }
    const tenant = db.data.tenants.find((t) => t.id === tenantIdParsed.data);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant ${tenantIdParsed.data} not found`);
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return errorResponse(400, "VALIDATION_ERROR", "Malformed JSON body");
    }
    const parsedBody = UpdatePlatformTenantModulesRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const result = updatePlatformTenantModulesState(db, tenant.id, parsedBody.data);
    if (!result.ok) {
      return errorResponse(result.status, result.code, result.message, result.details);
    }

    notifyMockDbChanged();
    return HttpResponse.json(result.data);
  }),

  http.get(OFFICE_MODULES_PATH, ({ params }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.office.module.read");
    if (denied) return denied;

    const tenantIdParsed = UuidV7Schema.safeParse(params.tenantId);
    const officeIdParsed = UuidV7Schema.safeParse(params.officeId);
    if (!tenantIdParsed.success || !officeIdParsed.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid tenantId or officeId");
    }
    const tenant = db.data.tenants.find((t) => t.id === tenantIdParsed.data);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant ${tenantIdParsed.data} not found`);
    }
    const office = db.data.offices.find(
      (o) => o.id === officeIdParsed.data && o.tenantId === tenant.id
    );
    if (!office) {
      return errorResponse(404, "OFFICE_NOT_FOUND", `Office ${officeIdParsed.data} not found`);
    }

    if (currentMockControls().empty) {
      return HttpResponse.json({
        tenantId: tenant.id,
        officeId: office.id,
        tenantGranted: [],
        granted: [],
        enabled: [],
      });
    }

    return HttpResponse.json(getPlatformOfficeModulesState(db, tenant.id, office.id));
  }),

  http.put(OFFICE_MODULES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const denied = requirePlatformPermission(db, "platform.office.module.update");
    if (denied) return denied;

    const tenantIdParsed = UuidV7Schema.safeParse(params.tenantId);
    const officeIdParsed = UuidV7Schema.safeParse(params.officeId);
    if (!tenantIdParsed.success || !officeIdParsed.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid tenantId or officeId");
    }
    const tenant = db.data.tenants.find((t) => t.id === tenantIdParsed.data);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant ${tenantIdParsed.data} not found`);
    }
    const office = db.data.offices.find(
      (o) => o.id === officeIdParsed.data && o.tenantId === tenant.id
    );
    if (!office) {
      return errorResponse(404, "OFFICE_NOT_FOUND", `Office ${officeIdParsed.data} not found`);
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return errorResponse(400, "VALIDATION_ERROR", "Malformed JSON body");
    }
    const parsedBody = UpdatePlatformOfficeModulesRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const currentUser = db.getCurrentUser();
    const result = updatePlatformOfficeModulesState(
      db,
      tenant.id,
      office.id,
      parsedBody.data,
      currentUser.id
    );
    if (!result.ok) {
      return errorResponse(result.status, result.code, result.message, result.details);
    }

    notifyMockDbChanged();
    return HttpResponse.json(result.data);
  }),
];
