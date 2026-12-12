import { HttpResponse, http } from "msw";
import {
  CreateTenantOfficeRequestSchema,
  TENANT_WORKSPACE_ERROR_CODES as CODES,
  UpdateTenantOfficeRequestSchema,
  UuidV7Schema,
  type OfficeLifecycleStatus,
  type TenantOfficeListResponse,
  type TenantOverviewDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  toIsoTimestamp,
  toLifecycleStatus,
  toOfficeLifecycleStatus,
  toPlatformTenantOffice,
  toTenantMemberDto,
} from "../mappers";
import { parseJsonBody } from "../office-state";

function toStoreOfficeStatus(status: OfficeLifecycleStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function parseUuidParam(rawValue: unknown, field: "tenantId" | "officeId", label: string) {
  const parsed = UuidV7Schema.safeParse(rawValue);
  if (!parsed.success) {
    return {
      ok: false as const,
      response: errorResponse(422, CODES.validationError, `Invalid ${label}`, [
        { field, message: `Expected a UUIDv7 ${label}` },
      ]),
    };
  }
  return { ok: true as const, value: parsed.data };
}

/**
 * Tenant Overview & Offices (`GET /tenants/{tenantId}/overview`,
 * `GET/POST /tenants/{tenantId}/offices`, `PATCH/DELETE /tenants/{tenantId}/offices/{officeId}`).
 * Permissions are documented in `src/contracts/registry/tenant.ts` and not enforced in mock mode (#3).
 */
export const tenantOfficeHandlers = [
  http.get("*/api/v1/tenants/:tenantId/overview", ({ params }) => {
    const parsedId = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedId.ok) return parsedId.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedId.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    const empty = currentMockControls().empty;
    const lifecycleStatus = toLifecycleStatus(tenant.status);
    const offices = empty ? [] : tenant.offices.map(toPlatformTenantOffice);
    const members = empty ? [] : tenant.members.map((m) => toTenantMemberDto(m, db.data.users));

    const body: TenantOverviewDto = {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: lifecycleStatus === "suspended" ? "suspended" : "active",
      lifecycleStatus,
      createdAt: toIsoTimestamp(tenant.createdAt),
      ownerName: tenant.ownerName ?? "",
      ownerEmail: tenant.ownerEmail ?? "",
      planKey: tenant.plan ?? "",
      officeCount: offices.length,
      memberCount: members.length,
      offices,
      members,
    };

    return HttpResponse.json(body);
  }),

  http.get("*/api/v1/tenants/:tenantId/offices", ({ params }) => {
    const parsedId = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedId.ok) return parsedId.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedId.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    const body: TenantOfficeListResponse = currentMockControls().empty
      ? []
      : db.getOfficesByTenant(tenant.id).map(toPlatformTenantOffice);
    return HttpResponse.json(body);
  }),

  http.post("*/api/v1/tenants/:tenantId/offices", async ({ params, request }) => {
    const parsedId = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedId.ok) return parsedId.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedId.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        CODES.tenantArchived,
        "Suspended tenants cannot create new offices."
      );
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateTenantOfficeRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { name, slug, location } = parsedBody.data;
    if (
      slug &&
      db.getOfficesByTenant(tenant.id).some((o) => o.slug.toLowerCase() === slug.toLowerCase())
    ) {
      return errorResponse(
        409,
        CODES.officeSlugConflict,
        "An office with that slug already exists in this tenant",
        [{ field: "slug", message: "An office with that slug already exists in this tenant" }]
      );
    }

    const created = db.createOffice(tenant.id, { name, location, slug });
    notifyMockDbChanged();

    const withCounts = db.getOfficesByTenant(tenant.id).find((o) => o.id === created.id);
    return HttpResponse.json(
      toPlatformTenantOffice(withCounts ?? { ...created, staffCount: 0 }),
      { status: 201 }
    );
  }),

  http.patch("*/api/v1/tenants/:tenantId/offices/:officeId", async ({ params, request }) => {
    const parsedTenant = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedTenant.ok) return parsedTenant.response;
    const parsedOffice = parseUuidParam(params.officeId, "officeId", "office id");
    if (!parsedOffice.ok) return parsedOffice.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedTenant.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        CODES.tenantArchived,
        "Suspended tenants cannot modify offices."
      );
    }

    const existing = db.getOfficesByTenant(tenant.id).find((o) => o.id === parsedOffice.value);
    if (!existing) {
      return errorResponse(404, CODES.officeNotFound, "Office not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateTenantOfficeRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { name, location, lifecycleStatus } = parsedBody.data;
    db.updateOffice(
      existing.id,
      {
        ...(name !== undefined ? { name } : {}),
        ...(location !== undefined ? { location } : {}),
        ...(lifecycleStatus !== undefined
          ? { status: toStoreOfficeStatus(lifecycleStatus) }
          : {}),
      },
      tenant.id
    );
    notifyMockDbChanged();

    const updated = db.getOfficesByTenant(tenant.id).find((o) => o.id === existing.id)!;
    return HttpResponse.json(toPlatformTenantOffice(updated));
  }),

  http.delete("*/api/v1/tenants/:tenantId/offices/:officeId", ({ params }) => {
    const parsedTenant = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedTenant.ok) return parsedTenant.response;
    const parsedOffice = parseUuidParam(params.officeId, "officeId", "office id");
    if (!parsedOffice.ok) return parsedOffice.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedTenant.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        CODES.tenantArchived,
        "Suspended tenants cannot delete offices."
      );
    }

    const existing = db.getOfficesByTenant(tenant.id).find((o) => o.id === parsedOffice.value);
    if (!existing) {
      return errorResponse(404, CODES.officeNotFound, "Office not found");
    }

    if (toOfficeLifecycleStatus(existing.status) !== "archived") {
      return errorResponse(
        409,
        CODES.officeNotArchived,
        "Archive this office before deleting it."
      );
    }

    db.deleteOffice(existing.id, tenant.id);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),
];
