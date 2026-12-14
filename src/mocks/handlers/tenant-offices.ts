import { HttpResponse, http } from "msw";
import {
  CreateOfficeRequestSchema,
  UpdateOfficeRequestSchema,
  UuidV7Schema,
  type OfficeDto,
  type OfficeWithRoleDto,
} from "@/contracts";
import type { OfficeSlug } from "@/lib/slugs";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toOfficeDto } from "../mappers";
import { buildOfficeAssignmentDto } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

function parseUuidParam(rawValue: unknown, field: "tenantId" | "officeId", label: string) {
  const parsed = UuidV7Schema.safeParse(rawValue);
  if (!parsed.success) {
    return {
      ok: false as const,
      response: errorResponse(422, "VALIDATION_ERROR", `Invalid ${label}`, [
        { field, message: `Expected a UUIDv7 ${label}` },
      ]),
    };
  }
  return { ok: true as const, value: parsed.data };
}

/**
 * Tenant Offices (`GET/POST /tenants/{tenantId}/offices`, `PATCH /tenants/{tenantId}/offices/{officeId}`).
 * Matches Qrew `packages/contracts/src/tenancy.ts` (`OfficeDto`, `OfficeWithRoleDto` for `my-offices`,
 * `CreateOfficeRequest`, `UpdateOfficeRequest`).
 */
export const tenantOfficeHandlers = [
  http.get("*/api/v1/tenants/:tenantId/offices", ({ params }) => {
    const parsedId = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedId.ok) return parsedId.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedId.value);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    const body: OfficeDto[] = currentMockControls().empty
      ? []
      : db.getOfficesByTenant(tenant.id).map(toOfficeDto);
    return HttpResponse.json(body);
  }),

  http.get("*/api/v1/tenants/:tenantId/my-offices", ({ params }) => {
    const parsedId = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedId.ok) return parsedId.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedId.value);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies OfficeWithRoleDto[]);
    }

    // Like Qrew: the owner gets every office, anyone else only the offices they are assigned to.
    const currentUser = db.getCurrentUser();
    const isOwner = tenant.qrewAccountUserId === currentUser.id;
    const tenantMembers = db.data.tenantMembers.filter((m) => m.tenantId === tenant.id);

    const body: OfficeWithRoleDto[] = [];
    for (const office of db.getOfficesByTenant(tenant.id)) {
      const officeRoles = db.getOfficeRoles(office.id);
      const staff = db.getOfficeStaff(office.id).find((s) => s.userId === currentUser.id);
      const assignment = staff
        ? buildOfficeAssignmentDto(db, office, staff, officeRoles, tenantMembers)
        : null;
      const hasAssignment = assignment?.status === "active";
      if (!isOwner && !hasAssignment) continue;
      body.push({
        ...toOfficeDto(office),
        tenantName: tenant.name,
        tenantSlug: tenant.slug,
        effectiveRoleKey: isOwner ? "tenant_owner" : (assignment?.roleKey ?? ""),
        effectiveRoleName: isOwner ? "Tenant Owner" : (assignment?.roleName ?? ""),
        officeRoleKey: assignment?.roleKey ?? null,
        assignmentId: assignment?.id ?? null,
        assignmentStatus: assignment?.status ?? null,
        customRoles: assignment?.customRoles ?? [],
        permissions: [
          ...(officeRoles.find((r) => r.id === assignment?.roleId)?.permissions ?? []),
        ],
      });
    }
    return HttpResponse.json(body);
  }),

  http.post("*/api/v1/tenants/:tenantId/offices", async ({ params, request }) => {
    const parsedId = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedId.ok) return parsedId.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedId.value);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        "TENANT_ARCHIVED",
        "Suspended tenants cannot create new offices."
      );
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOfficeRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { name, slug } = parsedBody.data;
    if (
      db.getOfficesByTenant(tenant.id).some((o) => o.slug.toLowerCase() === slug.toLowerCase())
    ) {
      return errorResponse(
        409,
        "OFFICE_SLUG_CONFLICT",
        "An office with that slug already exists in this tenant",
        [{ field: "slug", message: "An office with that slug already exists in this tenant" }]
      );
    }

    const created = db.createOffice(tenant.id, { name, slug });
    notifyMockDbChanged();

    return HttpResponse.json(toOfficeDto(created), { status: 201 });
  }),

  http.patch("*/api/v1/tenants/:tenantId/offices/:officeId", async ({ params, request }) => {
    const parsedTenant = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedTenant.ok) return parsedTenant.response;
    const parsedOffice = parseUuidParam(params.officeId, "officeId", "office id");
    if (!parsedOffice.ok) return parsedOffice.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedTenant.value);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(409, "TENANT_ARCHIVED", "Suspended tenants cannot modify offices.");
    }

    const existing = db.getOfficesByTenant(tenant.id).find((o) => o.id === parsedOffice.value);
    if (!existing) {
      return errorResponse(404, "OFFICE_NOT_FOUND", "Office not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { name, slug, status } = parsedBody.data;
    if (
      slug &&
      db
        .getOfficesByTenant(tenant.id)
        .some((o) => o.id !== existing.id && o.slug.toLowerCase() === slug.toLowerCase())
    ) {
      return errorResponse(
        409,
        "OFFICE_SLUG_CONFLICT",
        "An office with that slug already exists in this tenant",
        [{ field: "slug", message: "An office with that slug already exists in this tenant" }]
      );
    }

    db.updateOffice(
      existing.id,
      {
        ...(name !== undefined ? { name } : {}),
        ...(status !== undefined ? { status: status === "archived" ? "Archived" : "Active" } : {}),
      },
      tenant.id
    );
    if (slug !== undefined) {
      const target = db.data.offices.find((o) => o.id === existing.id);
      if (target) target.slug = slug as OfficeSlug;
    }
    notifyMockDbChanged();

    const updated = db.getOfficesByTenant(tenant.id).find((o) => o.id === existing.id)!;
    return HttpResponse.json(toOfficeDto(updated));
  }),
];
