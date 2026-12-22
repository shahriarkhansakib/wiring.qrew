import { HttpResponse, http } from "msw";
import type { PermissionKey } from "@/contracts";
import { can } from "@/lib/access";
import { getMockDb } from "../db";
import { errorResponse } from "../http";
import { currentMockControls } from "../inject";
import { getEmptyOfficeModulesView, getOfficeModulesView } from "../office-modules-state";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { buildAccessSnapshot } from "./access";

const MODULES_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/modules";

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

export const officeModuleHandlers = [
  http.get(MODULES_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const denied = requireModulePermission(db, resolved.tenantId, resolved.officeRecord.id, "office.module.read");
    if (denied) return denied;

    if (currentMockControls().empty) {
      return HttpResponse.json(getEmptyOfficeModulesView());
    }

    return HttpResponse.json(
      getOfficeModulesView(db, resolved.tenantId, resolved.officeRecord.id)
    );
  }),
];
