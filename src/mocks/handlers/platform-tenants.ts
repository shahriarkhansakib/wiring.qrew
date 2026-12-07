import { HttpResponse, http } from "msw";
import {
  PlatformTenantParamsSchema,
  type PlatformTenantListResponse,
  type PlatformTenantOfficeListResponse,
} from "@/contracts";
import { getMockDb } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { uuidToLegacyId } from "../ids";
import { currentMockControls } from "../inject";
import { toPlatformTenantListItem, toPlatformTenantOffice } from "../mappers";

/**
 * Platform → tenants. Permission (enforced by qrew1, not by the mock): platform:tenants:read.
 * 403 only comes from `?mock_error=403` until real access control exists (#3).
 */
export const platformTenantHandlers = [
  // GET /api/v1/platform/tenants — every tenant, any status, in store order. No pagination
  // (qrew1 returns a bare array; pagination is proposed upstream).
  http.get("*/api/v1/platform/tenants", () => {
    const body: PlatformTenantListResponse = currentMockControls().empty
      ? []
      : getMockDb().getTenants().map(toPlatformTenantListItem);
    return HttpResponse.json(body);
  }),

  // GET /api/v1/platform/tenants/{tenantId}/offices — proposed. 422 for a malformed id,
  // 404 TENANT_NOT_FOUND for an id no tenant has.
  http.get("*/api/v1/platform/tenants/:tenantId/offices", ({ params }) => {
    const parsed = PlatformTenantParamsSchema.safeParse(params);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid tenant id");

    const db = getMockDb();
    const legacyTenantId = uuidToLegacyId(
      parsed.data.tenantId,
      db.getTenants().map((tenant) => tenant.id)
    );
    if (!legacyTenantId) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    const body: PlatformTenantOfficeListResponse = currentMockControls().empty
      ? []
      : db.getOfficesByTenant(legacyTenantId).map(toPlatformTenantOffice);
    return HttpResponse.json(body);
  }),
];
