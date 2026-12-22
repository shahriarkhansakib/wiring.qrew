import { HttpResponse, http } from "msw";
import {
  OfficeModuleKeySchema,
  UpdateOfficeConfigSettingsRequestSchema,
  type PermissionKey,
} from "@/contracts";
import { can } from "@/lib/access";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  disableOfficeModuleState,
  enableOfficeModuleState,
  getEnabledModuleDependents,
  getEnabledOfficeModuleKeys,
  getMissingModuleDependencies,
  getOfficeAdminRoleManagement,
  isOfficeModuleGranted,
  isTenantModuleToggleAllowed,
  getEmptyOfficeModulesView,
  getOfficeModulesView,
  setOfficeAdminRoleManagement,
} from "../office-modules-state";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";
import { buildAccessSnapshot } from "./access";

const MODULES_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/modules";
const MODULE_PATH = `${MODULES_PATH}/:moduleKey`;
const CONFIG_SETTINGS_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/config/settings";

function requireModulePermission(
  db: ReturnType<typeof getMockDb>,
  tenantId: string,
  officeId: string,
  permission: PermissionKey
) {
  const snapshot = buildAccessSnapshot(db);
  const check = can(snapshot, permission, { type: "office", tenantId, officeId }, undefined, {
    requiredModule: null,
  });
  if (!check.allowed) {
    return errorResponse(403, "FORBIDDEN", "You do not have permission to manage office modules");
  }
  return null;
}

function requireConfigSettingsPermission(
  db: ReturnType<typeof getMockDb>,
  tenantId: string,
  officeId: string
) {
  const snapshot = buildAccessSnapshot(db);
  const check = can(
    snapshot,
    "office.settings.update",
    { type: "office", tenantId, officeId },
    undefined,
    { requiredModule: "office_config" }
  );
  if (!check.allowed) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "You do not have permission to manage office configuration settings"
    );
  }
  return null;
}

export const officeModuleHandlers = [
  http.get(MODULES_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const denied = requireModulePermission(db, resolved.tenantId, resolved.officeRecord.id, "office.module.read");
    if (denied) return denied;

    if (currentMockControls().empty) {
      return HttpResponse.json(
        getEmptyOfficeModulesView(isTenantModuleToggleAllowed(db, resolved.tenantId))
      );
    }

    return HttpResponse.json(
      getOfficeModulesView(db, resolved.tenantId, resolved.officeRecord.id)
    );
  }),

  http.put(MODULE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const denied = requireModulePermission(db, resolved.tenantId, resolved.officeRecord.id, "office.module.enable");
    if (denied) return denied;

    const parsedKey = OfficeModuleKeySchema.safeParse(params.moduleKey);
    if (!parsedKey.success) {
      return errorResponse(404, "MODULE_NOT_FOUND", `Unknown module "${String(params.moduleKey)}"`);
    }

    if (!isTenantModuleToggleAllowed(db, resolved.tenantId)) {
      return errorResponse(403, "MODULE_TOGGLE_DISABLED", "Module toggling is disabled for this tenant");
    }

    if (!isOfficeModuleGranted(db, resolved.tenantId, resolved.officeRecord.id, parsedKey.data)) {
      return errorResponse(403, "MODULE_NOT_GRANTED", "This module is not granted to the office");
    }

    const alreadyEnabled = getEnabledOfficeModuleKeys(
      db,
      resolved.tenantId,
      resolved.officeRecord.id
    ).includes(parsedKey.data);
    if (!alreadyEnabled) {
      const missingDeps = getMissingModuleDependencies(
        db,
        resolved.tenantId,
        resolved.officeRecord.id,
        parsedKey.data
      );
      if (missingDeps.length > 0) {
        return errorResponse(
          409,
          "MODULE_DEPENDENCY_MISSING",
          `Cannot enable "${parsedKey.data}" without required modules: ${missingDeps.join(", ")}`
        );
      }
    }

    const currentUser = db.getCurrentUser();
    const membership = db.data.tenantMembers.find(
      (m) => m.tenantId === resolved.tenantId && m.userId === currentUser.id
    );
    const dto = enableOfficeModuleState(
      db,
      resolved.tenantId,
      resolved.officeRecord.id,
      parsedKey.data,
      membership?.id ?? null
    );
    notifyMockDbChanged();
    return HttpResponse.json(dto);
  }),

  http.delete(MODULE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const denied = requireModulePermission(db, resolved.tenantId, resolved.officeRecord.id, "office.module.disable");
    if (denied) return denied;

    const parsedKey = OfficeModuleKeySchema.safeParse(params.moduleKey);
    if (!parsedKey.success) {
      return errorResponse(404, "MODULE_NOT_FOUND", `Unknown module "${String(params.moduleKey)}"`);
    }

    if (!isTenantModuleToggleAllowed(db, resolved.tenantId)) {
      return errorResponse(403, "MODULE_TOGGLE_DISABLED", "Module toggling is disabled for this tenant");
    }

    const activeDependents = getEnabledModuleDependents(
      db,
      resolved.tenantId,
      resolved.officeRecord.id,
      parsedKey.data
    );
    if (activeDependents.length > 0) {
      return errorResponse(
        409,
        "MODULE_HAS_DEPENDENTS",
        `Cannot disable "${parsedKey.data}" while dependent modules are enabled: ${activeDependents.join(", ")}`
      );
    }

    disableOfficeModuleState(db, resolved.tenantId, resolved.officeRecord.id, parsedKey.data);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(CONFIG_SETTINGS_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const denied = requireConfigSettingsPermission(db, resolved.tenantId, resolved.officeRecord.id);
    if (denied) return denied;

    return HttpResponse.json({
      officeAdminRoleManagement: getOfficeAdminRoleManagement(
        db,
        resolved.tenantId,
        resolved.officeRecord.id
      ),
    });
  }),

  http.patch(CONFIG_SETTINGS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const denied = requireConfigSettingsPermission(db, resolved.tenantId, resolved.officeRecord.id);
    if (denied) return denied;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeConfigSettingsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const dto = setOfficeAdminRoleManagement(
      db,
      resolved.tenantId,
      resolved.officeRecord.id,
      parsedBody.data.officeAdminRoleManagement
    );
    notifyMockDbChanged();
    return HttpResponse.json(dto);
  }),
];
