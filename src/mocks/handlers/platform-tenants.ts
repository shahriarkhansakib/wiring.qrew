import { HttpResponse, http } from "msw";
import {
  ArchivePlatformTenantRequestSchema,
  CreatePlatformTenantOfficeRequestSchema,
  CreatePlatformTenantRequestSchema,
  PaginationQuerySchema,
  PlatformTenantParamsSchema,
  UpdatePlatformTenantRequestSchema,
  UpdatePlatformTenantStatusRequestSchema,
  type DeletePlatformTenantResponse,
  type PaginatedPlatformTenantOfficesResponse,
  type PaginatedPlatformTenantsResponse,
  type TenantDto,
  type TenantLifecycleStatus,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toIsoTimestamp, toPlatformTenantListItem, toPlatformTenantOffice } from "../mappers";
import { paginate, parseJsonBody, searchParams } from "../office-state";

function toStoreTenantStatus(status: TenantLifecycleStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/**
 * Platform → tenants. Read: `platform:tenants:read`, write: `platform:tenants:manage`.
 * 403 only comes from `?mock_error=403` until real access control exists (#3).
 */
export const platformTenantHandlers = [
  // GET /api/v1/platform/tenants?page&pageSize — paginated in store order.
  http.get("*/api/v1/platform/tenants", ({ request }) => {
    const query = PaginationQuerySchema.safeParse(searchParams(request));
    if (!query.success) return validationErrorResponse(query.error, "Invalid pagination");

    const items = currentMockControls().empty
      ? []
      : getMockDb().getTenants().map(toPlatformTenantListItem);
    const body: PaginatedPlatformTenantsResponse = paginate(items, query.data);
    return HttpResponse.json(body);
  }),

  // POST /api/v1/platform/tenants — create tenant
  http.post("*/api/v1/platform/tenants", async ({ request }) => {
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreatePlatformTenantRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const db = getMockDb();
    const { name, slug, ownerName, ownerEmail, planKey, lifecycleStatus } = parsedBody.data;
    if (slug && db.getTenants().some((t) => t.slug.toLowerCase() === slug.toLowerCase())) {
      return errorResponse(409, "TENANT_SLUG_CONFLICT", "A tenant with that slug already exists");
    }

    try {
      const created = db.createTenant({
        name,
        ownerName: ownerName ?? "Tenant Owner",
        ownerEmail: ownerEmail ?? "owner@example.com",
        plan: planKey,
        status: lifecycleStatus ? toStoreTenantStatus(lifecycleStatus) : "Active",
      });
      if (slug) {
        created.slug = slug as typeof created.slug;
      }
      notifyMockDbChanged();
      const withCounts = db.getTenants().find((t) => t.id === created.id);
      return HttpResponse.json(
        toPlatformTenantListItem(withCounts ?? { ...created, officeCount: 0, memberCount: 1 }),
        { status: 201 }
      );
    } catch (err) {
      return errorResponse(
        422,
        "VALIDATION_ERROR",
        err instanceof Error ? err.message : "Could not create tenant"
      );
    }
  }),

  // PATCH /api/v1/platform/tenants/{tenantId} — update tenant
  http.patch("*/api/v1/platform/tenants/:tenantId", async ({ params, request }) => {
    const parsedParams = PlatformTenantParamsSchema.safeParse({ tenantId: params.tenantId });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error, "Invalid tenant id");

    const db = getMockDb();
    const tenantId = parsedParams.data.tenantId.toLowerCase();
    const existing = db.getTenants().find((t) => t.id.toLowerCase() === tenantId);
    if (!existing) return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdatePlatformTenantRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { name, slug, ownerName, ownerEmail, planKey, lifecycleStatus } = parsedBody.data;
    if (
      slug &&
      db
        .getTenants()
        .some((t) => t.id.toLowerCase() !== tenantId && t.slug.toLowerCase() === slug.toLowerCase())
    ) {
      return errorResponse(409, "TENANT_SLUG_CONFLICT", "A tenant with that slug already exists");
    }

    db.updateTenant(existing.id, {
      ...(name !== undefined ? { name } : {}),
      ...(ownerName !== undefined ? { ownerName } : {}),
      ...(ownerEmail !== undefined ? { ownerEmail } : {}),
      ...(planKey !== undefined ? { plan: planKey } : {}),
      ...(lifecycleStatus !== undefined ? { status: toStoreTenantStatus(lifecycleStatus) } : {}),
    });
    if (slug !== undefined) {
      const target = db.data.tenants.find((t) => t.id === existing.id);
      if (target) target.slug = slug as typeof target.slug;
    }

    notifyMockDbChanged();
    const updated = db.getTenants().find((t) => t.id === existing.id)!;
    return HttpResponse.json(toPlatformTenantListItem(updated));
  }),

  // PATCH /api/v1/platform/tenants/{tenantId}/status — Qrew status update (active | suspended)
  http.patch("*/api/v1/platform/tenants/:tenantId/status", async ({ params, request }) => {
    const parsedParams = PlatformTenantParamsSchema.safeParse({ tenantId: params.tenantId });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error, "Invalid tenant id");

    const db = getMockDb();
    const tenantId = parsedParams.data.tenantId.toLowerCase();
    const existing = db.getTenants().find((t) => t.id.toLowerCase() === tenantId);
    if (!existing) return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdatePlatformTenantStatusRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const nextStatus = parsedBody.data.status;
    db.updateTenant(existing.id, {
      status: nextStatus === "suspended" ? "Suspended" : "Active",
    });
    notifyMockDbChanged();

    const updated = db.getTenants().find((t) => t.id === existing.id)!;
    const dto: TenantDto = {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      status: nextStatus,
      createdAt: toIsoTimestamp(updated.createdAt),
    };
    return HttpResponse.json(dto);
  }),

  // POST /api/v1/platform/tenants/{tenantId}/archive — suspend (archive) or restore
  http.post("*/api/v1/platform/tenants/:tenantId/archive", async ({ params, request }) => {
    const parsedParams = PlatformTenantParamsSchema.safeParse({ tenantId: params.tenantId });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error, "Invalid tenant id");

    const db = getMockDb();
    const tenantId = parsedParams.data.tenantId.toLowerCase();
    const existing = db.getTenants().find((t) => t.id.toLowerCase() === tenantId);
    if (!existing) return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ArchivePlatformTenantRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    db.updateTenant(existing.id, { status: parsedBody.data.archived ? "Suspended" : "Active" });
    notifyMockDbChanged();
    const updated = db.getTenants().find((t) => t.id === existing.id)!;
    return HttpResponse.json(toPlatformTenantListItem(updated));
  }),

  // DELETE /api/v1/platform/tenants/{tenantId} — delete only from archive and only when empty
  http.delete("*/api/v1/platform/tenants/:tenantId", ({ params }) => {
    const parsedParams = PlatformTenantParamsSchema.safeParse({ tenantId: params.tenantId });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error, "Invalid tenant id");

    const db = getMockDb();
    const tenantId = parsedParams.data.tenantId.toLowerCase();
    const existing = db.getTenants().find((t) => t.id.toLowerCase() === tenantId);
    if (!existing) return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");

    if (existing.status.toLowerCase() !== "suspended") {
      return errorResponse(
        409,
        "TENANT_NOT_ARCHIVED",
        "Tenant must be archived (suspended) before permanent deletion"
      );
    }

    if (db.getOfficesByTenant(existing.id).length > 0) {
      return errorResponse(
        409,
        "TENANT_NOT_EMPTY",
        "Remove or archive all offices before permanently deleting this tenant"
      );
    }

    db.deleteTenant(existing.id);
    notifyMockDbChanged();
    const res: DeletePlatformTenantResponse = { deleted: true, id: existing.id };
    return HttpResponse.json(res);
  }),

  // GET /api/v1/platform/tenants/{tenantId}/offices?page&pageSize — 422 for a malformed id or
  // invalid pagination, 404 TENANT_NOT_FOUND for an id no tenant has.
  http.get("*/api/v1/platform/tenants/:tenantId/offices", ({ params, request }) => {
    const parsed = PlatformTenantParamsSchema.safeParse({ tenantId: params.tenantId });
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid tenant id");

    const query = PaginationQuerySchema.safeParse(searchParams(request));
    if (!query.success) return validationErrorResponse(query.error, "Invalid pagination");

    const db = getMockDb();
    const tenantId = parsed.data.tenantId.toLowerCase();
    if (!db.getTenants().some((tenant) => tenant.id.toLowerCase() === tenantId)) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    const items = currentMockControls().empty
      ? []
      : db.getOfficesByTenant(tenantId).map(toPlatformTenantOffice);
    const body: PaginatedPlatformTenantOfficesResponse = paginate(items, query.data);
    return HttpResponse.json(body);
  }),

  // POST /api/v1/platform/tenants/{tenantId}/offices — create office under tenant
  http.post("*/api/v1/platform/tenants/:tenantId/offices", async ({ params, request }) => {
    const parsedParams = PlatformTenantParamsSchema.safeParse({ tenantId: params.tenantId });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error, "Invalid tenant id");

    const db = getMockDb();
    const tenantId = parsedParams.data.tenantId.toLowerCase();
    const tenant = db.getTenants().find((t) => t.id.toLowerCase() === tenantId);
    if (!tenant) return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        "TENANT_ARCHIVED",
        "Archived tenants are read-only and cannot add offices"
      );
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreatePlatformTenantOfficeRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { name, slug, location } = parsedBody.data;
    if (
      slug &&
      db.getOfficesByTenant(tenant.id).some((o) => o.slug.toLowerCase() === slug.toLowerCase())
    ) {
      return errorResponse(409, "OFFICE_SLUG_CONFLICT", "An office with that slug already exists");
    }

    const created = db.createOffice(tenant.id, { name, location });
    if (slug) {
      created.slug = slug as typeof created.slug;
    }
    notifyMockDbChanged();
    const withCounts = db.getOfficesByTenant(tenant.id).find((o) => o.id === created.id);
    return HttpResponse.json(
      toPlatformTenantOffice(withCounts ?? { ...created, staffCount: 0 }),
      { status: 201 }
    );
  }),
];
