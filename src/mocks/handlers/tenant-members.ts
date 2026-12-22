import { HttpResponse, http } from "msw";
import {
  CreateInvitationRequestSchema,
  UpdateMemberStatusRequestSchema,
  UuidV7Schema,
  type MembershipStatus,
  type OfficeAssignmentDto,
  type TenantInvitationDto,
  type TenantMemberDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toIsoTimestamp } from "../mappers";
import {
  buildMemberCustomRoles,
  actsAsTenantOwner,
  buildOfficeAssignmentDto,
  findRoleByName,
  isActiveTenantOwnerMember,
  isOwnerRole,
  ownerProtectionRefusal,
  ownerRoleAssignmentRefusal,
} from "../office-role-mappers";
import { officeOwnerProtectedRefusal, ownsAnyOffice } from "../office-ownership";
import { parseJsonBody } from "../office-state";

/** Per-DataStore in-memory invitation list (test-isolated). */
const storeInvitations = new WeakMap<DataStore, Map<string, TenantInvitationDto[]>>();

function getTenantInvitations(db: DataStore, tenantId: string): TenantInvitationDto[] {
  let byTenant = storeInvitations.get(db);
  if (!byTenant) {
    byTenant = new Map();
    storeInvitations.set(db, byTenant);
  }
  let list = byTenant.get(tenantId);
  if (!list) {
    list = [];
    byTenant.set(tenantId, list);
  }
  return list;
}

function parseUuidParam(rawValue: unknown, field: "tenantId" | "membershipId" | "invitationId", label: string) {
  const parsed = UuidV7Schema.safeParse(rawValue);
  if (!parsed.success) {
    return { ok: false as const, response: errorResponse(422, "VALIDATION_ERROR", `Invalid ${label}`, [{ field, message: `Expected a UUIDv7 ${label}` }]) };
  }
  return { ok: true as const, value: parsed.data };
}

function resolveTenantByParam(rawTenantId: unknown) {
  const parsedId = parseUuidParam(rawTenantId, "tenantId", "tenant id");
  if (!parsedId.ok) return parsedId;
  const db = getMockDb();
  const tenant = db.getTenantById(parsedId.value);
  if (!tenant) return { ok: false as const, response: errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found") };
  return { ok: true as const, db, tenant };
}

function toMembershipStatus(raw: string | undefined | null): MembershipStatus {
  const lower = (raw ?? "Active").trim().toLowerCase();
  if (lower === "suspended") return "suspended";
  if (lower === "revoked") return "revoked";
  return "active";
}

function countActiveOwners(db: DataStore, tenantId: string): number {
  return db.getTenantMembers(tenantId).filter(isActiveTenantOwnerMember).length;
}

/**
 * Tenant Members & Invitations (Qrew endpoints):
 * - `GET /api/v1/tenants/{tenantId}/members` -> `TenantMemberDto[]`
 * - `GET/POST /api/v1/tenants/{tenantId}/invitations`
 * - `DELETE /api/v1/tenants/{tenantId}/invitations/{invitationId}`
 * - `PATCH /api/v1/tenants/{tenantId}/members/{membershipId}/status`
 * - `DELETE /api/v1/tenants/{tenantId}/members/{membershipId}`
 */
export const tenantMemberHandlers = [
  http.get("*/api/v1/tenants/:tenantId/members", ({ params }) => {
    const resolved = resolveTenantByParam(params.tenantId);
    if (!resolved.ok) return resolved.response;
    const { db, tenant } = resolved;

    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies TenantMemberDto[]);
    }

    const studioRoles = db.getTenantStudioRoles(tenant.id);
    const tenantRoles = studioRoles.filter((r) => r.scopeType === "tenant");
    const tenantOffices = db.getOfficesByTenant(tenant.id);
    const tenantMembers = db.data.tenantMembers.filter((m) => m.tenantId === tenant.id);

    const officeAssignmentsByUserId = new Map<string, OfficeAssignmentDto[]>();
    for (const office of tenantOffices) {
      const officeRoles = db.getOfficeRoles(office.id);
      for (const staff of db.getOfficeStaff(office.id)) {
        const dto = buildOfficeAssignmentDto(db, office, staff, officeRoles, tenantMembers);
        const list = officeAssignmentsByUserId.get(staff.userId) ?? [];
        list.push(dto);
        officeAssignmentsByUserId.set(staff.userId, list);
      }
    }

    const members: TenantMemberDto[] = db.getTenantMembers(tenant.id).map((m) => {
      const matchedRole = findRoleByName(tenantRoles, m.tenantRole);
      // Demo custom roles kept only by name have no studio record; `""` is no role.
      const hasRole = m.tenantRole.trim() !== "";
      const roleId = hasRole ? (matchedRole?.id ?? m.id) : null;
      const roleName = hasRole ? (matchedRole?.name ?? m.tenantRole) : null;
      const roleKey = hasRole
        ? (matchedRole?.key ?? m.tenantRole.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"))
        : null;
      const isOwner =
        roleKey === "tenant_owner" ||
        tenant.ownerEmail.toLowerCase() === m.user.email.toLowerCase();

      return {
        id: m.id,
        tenantId: m.tenantId,
        userId: m.userId,
        accountType: isOwner ? "universal" : "tenant_local",
        email: m.user.email,
        name: m.user.name,
        roleId,
        roleKey,
        roleName,
        customRoles: buildMemberCustomRoles(db, tenant.id, m.customRoleIds),
        status: toMembershipStatus(m.status),
        officeAssignments: officeAssignmentsByUserId.get(m.userId) ?? [],
        createdAt: toIsoTimestamp(m.joinedAt),
      };
    });

    return HttpResponse.json(members);
  }),

  http.get("*/api/v1/tenants/:tenantId/invitations", ({ params }) => {
    const resolved = resolveTenantByParam(params.tenantId);
    if (!resolved.ok) return resolved.response;
    const { db, tenant } = resolved;

    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies TenantInvitationDto[]);
    }

    return HttpResponse.json(getTenantInvitations(db, tenant.id));
  }),

  http.post("*/api/v1/tenants/:tenantId/invitations", async ({ params, request }) => {
    const resolved = resolveTenantByParam(params.tenantId);
    if (!resolved.ok) return resolved.response;
    const { db, tenant } = resolved;

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        "TENANT_ARCHIVED",
        "Suspended tenants cannot invite new members."
      );
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateInvitationRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { email, roleId, officeId, officeRoleId } = parsedBody.data;
    const normalizedEmail = email.trim().toLowerCase();

    const existingMember = db
      .getTenantMembers(tenant.id)
      .find((m) => m.user.email.trim().toLowerCase() === normalizedEmail);
    if (existingMember) {
      return errorResponse(
        409,
        "MEMBER_ALREADY_EXISTS",
        `${email} is already a member of this tenant.`
      );
    }

    const invitations = getTenantInvitations(db, tenant.id);
    if (
      invitations.some(
        (inv) => inv.status === "pending" && inv.email.trim().toLowerCase() === normalizedEmail
      )
    ) {
      return errorResponse(
        409,
        "INVITATION_ALREADY_PENDING",
        `A pending invitation already exists for ${email}.`
      );
    }

    const tenantRole = roleId
      ? db.getTenantStudioRoles(tenant.id).find((r) => r.id === roleId && r.scopeType === "tenant")
      : null;
    if (tenantRole === undefined) {
      return errorResponse(404, "ROLE_NOT_FOUND", "Tenant role not found");
    }
    if (isOwnerRole(tenantRole ?? undefined)) {
      return errorResponse(
        403,
        "OWNER_INVITE_FORBIDDEN",
        "Cannot invite directly as Tenant Owner; invite as a member first and transfer ownership."
      );
    }

    let officeName: string | null = null;
    let resolvedOfficeRoleKey: string | null = null;
    if (officeId) {
      const office = db.getOfficesByTenant(tenant.id).find((o) => o.id === officeId);
      if (!office) {
        return errorResponse(404, "OFFICE_NOT_FOUND", "Office not found");
      }
      officeName = office.name;
      if (officeRoleId) {
        const officeRole = db.getOfficeRoles(office.id).find((r) => r.id === officeRoleId);
        if (!officeRole) {
          return errorResponse(404, "ROLE_NOT_FOUND", "Office role not found");
        }
        if (isOwnerRole(officeRole)) return ownerRoleAssignmentRefusal();
        resolvedOfficeRoleKey =
          officeRole.key ?? officeRole.name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
      }
    }

    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const created: TenantInvitationDto = {
      id: uuidV7(),
      tenantId: tenant.id,
      email: email.trim(),
      roleId: tenantRole?.id ?? null,
      roleKey: tenantRole?.key ?? null,
      roleName: tenantRole?.name ?? null,
      officeId: officeId ?? null,
      officeName,
      officeRoleId: officeRoleId ?? null,
      officeRoleKey: resolvedOfficeRoleKey,
      status: "pending",
      expiresAt: expires.toISOString(),
      acceptedAt: null,
      revokedAt: null,
      createdAt: now.toISOString(),
    };

    invitations.unshift(created);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.delete(
    "*/api/v1/tenants/:tenantId/invitations/:invitationId",
    ({ params }) => {
      const resolved = resolveTenantByParam(params.tenantId);
      if (!resolved.ok) return resolved.response;
      const { db, tenant } = resolved;
      const parsedInv = parseUuidParam(params.invitationId, "invitationId", "invitation id");
      if (!parsedInv.ok) return parsedInv.response;

      const invitations = getTenantInvitations(db, tenant.id);
      const index = invitations.findIndex((inv) => inv.id === parsedInv.value);
      if (index === -1) {
        return errorResponse(404, "INVITATION_NOT_FOUND", "Invitation not found");
      }

      const existing = invitations[index];
      if (existing.status !== "pending") {
        return errorResponse(
          409,
          "INVITATION_NOT_PENDING",
          `Cannot revoke an invitation with status "${existing.status}".`
        );
      }

      invitations[index] = {
        ...existing,
        status: "revoked",
        revokedAt: new Date().toISOString(),
      };
      notifyMockDbChanged();
      return HttpResponse.json({ id: existing.id, status: "revoked" as const });
    }
  ),

  http.patch(
    "*/api/v1/tenants/:tenantId/members/:membershipId/status",
    async ({ params, request }) => {
      const resolved = resolveTenantByParam(params.tenantId);
      if (!resolved.ok) return resolved.response;
      const { db, tenant } = resolved;
      const parsedMember = parseUuidParam(params.membershipId, "membershipId", "membership id");
      if (!parsedMember.ok) return parsedMember.response;

      if (tenant.status.toLowerCase() === "suspended") {
        return errorResponse(
          409,
          "TENANT_ARCHIVED",
          "Suspended tenants cannot modify member statuses."
        );
      }

      const existingMember = db.data.tenantMembers.find(
        (m) => m.tenantId === tenant.id && m.id === parsedMember.value
      );
      if (!existingMember) {
        return errorResponse(404, "MEMBER_NOT_FOUND", "Tenant membership not found");
      }

      const json = await parseJsonBody(request);
      if ("response" in json) return json.response;

      const parsedBody = UpdateMemberStatusRequestSchema.safeParse(json.body);
      if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

      const nextStatus = parsedBody.data.status;
      if (existingMember.tenantRole === "Tenant Owner" && !actsAsTenantOwner(db, tenant.id)) {
        return ownerProtectionRefusal();
      }
      if (
        nextStatus !== "active" &&
        isActiveTenantOwnerMember(existingMember) &&
        countActiveOwners(db, tenant.id) <= 1
      ) {
        return errorResponse(
          409,
          "LAST_OWNER_PROTECTED",
          "Cannot suspend or revoke the last active Tenant Owner. Transfer ownership or assign another owner first."
        );
      }

      if (nextStatus !== "active" && ownsAnyOffice(db, tenant.id, existingMember.userId)) {
        return officeOwnerProtectedRefusal();
      }

      existingMember.status =
        nextStatus === "suspended" ? "Suspended" : nextStatus === "revoked" ? "Revoked" : "Active";
      notifyMockDbChanged();
      return HttpResponse.json({ id: existingMember.id, status: nextStatus });
    }
  ),

  http.delete(
    "*/api/v1/tenants/:tenantId/members/:membershipId",
    ({ params }) => {
      const resolved = resolveTenantByParam(params.tenantId);
      if (!resolved.ok) return resolved.response;
      const { db, tenant } = resolved;
      const parsedMember = parseUuidParam(params.membershipId, "membershipId", "membership id");
      if (!parsedMember.ok) return parsedMember.response;

      if (tenant.status.toLowerCase() === "suspended") {
        return errorResponse(
          409,
          "TENANT_ARCHIVED",
          "Suspended tenants cannot remove members."
        );
      }

      const existingMember = db.data.tenantMembers.find(
        (m) => m.tenantId === tenant.id && m.id === parsedMember.value
      );
      if (!existingMember) {
        return errorResponse(404, "MEMBER_NOT_FOUND", "Tenant membership not found");
      }

      // An owner changes role first; Qrew never deletes one outright.
      if (existingMember.tenantRole === "Tenant Owner") {
        return errorResponse(403, "OWNER_DELETE_FORBIDDEN", "Cannot permanently delete a Tenant Owner");
      }

      if (ownsAnyOffice(db, tenant.id, existingMember.userId)) {
        return officeOwnerProtectedRefusal();
      }

      const user = db.data.users.find((u) => u.id === existingMember.userId);
      db.removeTenantMember(tenant.id, existingMember.userId);
      notifyMockDbChanged();

      return HttpResponse.json({
        id: existingMember.id,
        email: user?.email ?? "member@qrew.demo",
        deleted: true as const,
      });
    }
  ),
];
