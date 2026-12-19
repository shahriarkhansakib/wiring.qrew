import { HttpResponse, http } from "msw";
import { ACTIVE_OFFICE_MODULE_KEYS, OfficeModuleKeySchema, type PermissionKey } from "@/contracts";
import { can } from "@/lib/access";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  disableOfficeModuleState,
  enableOfficeModuleState,
  getEnabledModuleDependents,
  getEnabledOfficeModuleKeys,
  getMissingModuleDependencies,
  isOfficeModuleGranted,
  isTenantModuleToggleAllowed,
  getOfficeModulesView,
} from "../office-modules-state";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { buildAccessSnapshot } from "./access";

const MODULES_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/modules";
const MODULE_PATH = `${MODULES_PATH}/:moduleKey`;

function requireModulePermission(
  db: ReturnType<typeof getMockDb>,
  tenantId: string,
  permission: PermissionKey
) {
  const snapshot = buildAccessSnapshot(db);
  const check = can(snapshot, permission, { type: "tenant", tenantId });
  if (!check.allowed) {
    return errorResponse(403, "FORBIDDEN", "You do not have permission to manage office modules");
  }
  return null;
}

export const officeModuleHandlers = [
  http.get(MODULES_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const denied = requireModulePermission(db, resolved.tenantId, "office.module.read");
    if (denied) return denied;

    if (currentMockControls().empty) {
      return HttpResponse.json({
        allowModuleToggle: isTenantModuleToggleAllowed(db, resolved.tenantId),
        modules: ACTIVE_OFFICE_MODULE_KEYS.map((moduleKey) => ({
          moduleKey,
          granted: false,
          enabled: false,
          enabledAt: null,
          enabledBy: null,
        })),
      });
    }

    return HttpResponse.json(
      getOfficeModulesView(db, resolved.tenantId, resolved.officeRecord.id)
    );
  }),

  http.put(MODULE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const denied = requireModulePermission(db, resolved.tenantId, "office.module.enable");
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

    const denied = requireModulePermission(db, resolved.tenantId, "office.module.disable");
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
];
