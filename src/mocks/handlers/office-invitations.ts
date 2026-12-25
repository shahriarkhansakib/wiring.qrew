import { HttpResponse, http } from "msw";
import {
  CreateOfficeInvitationRequestSchema,
  UuidV7Schema,
  type PermissionKey,
  type TenantInvitationDto,
} from "@/contracts";
import { can } from "@/lib/access";
import type { DataStore } from "@/lib/data-store";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  addInvitationRecord,
  findInvitationById,
  findPendingOfficeInvitationByEmail,
  isInvitationExpired,
  isOfficeInvitation,
  listOfficeInvitationRecords,
  revokeInvitationRecord,
} from "../invitations-state";
import {
  isOwnerRole,
  ownerRoleAssignmentRefusal,
  resolveTenantAndOffice,
} from "../office-role-mappers";
import { parseJsonBody } from "../office-state";
import { buildAccessSnapshot } from "./access";

const OFFICE_INVITATIONS_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/invitations";

function allows(
  db: DataStore,
  key: PermissionKey,
  scope: Parameters<typeof can>[2]
): boolean {
  return can(buildAccessSnapshot(db), key, scope).allowed;
}

const forbidden = () =>
  errorResponse(403, "FORBIDDEN", "You do not have permission to perform this action");

/**
 * Office-scoped invitations (Qrew #140 / PR #204):
 * - `GET /api/v1/tenants/{tenantId}/offices/{officeId}/invitations` (`office.member.read`)
 * - `POST /api/v1/tenants/{tenantId}/offices/{officeId}/invitations` (`office.member.add`)
 * - `DELETE /api/v1/tenants/{tenantId}/offices/{officeId}/invitations/{invitationId}` (`office.member.add`)
 */
export const officeInvitationHandlers = [
  http.get(OFFICE_INVITATIONS_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { tenantId, officeRecord } = resolved;
    const officeScope = { type: "office" as const, tenantId, officeId: officeRecord.id };
    if (!allows(db, "office.member.read", officeScope)) return forbidden();

    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies TenantInvitationDto[]);
    }

    const items = listOfficeInvitationRecords(db, tenantId, officeRecord.id).map((r) => r.dto);
    return HttpResponse.json(items);
  }),

  http.post(OFFICE_INVITATIONS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { tenantId, officeRecord } = resolved;
    const officeScope = { type: "office" as const, tenantId, officeId: officeRecord.id };
    if (!allows(db, "office.member.add", officeScope)) return forbidden();

    const tenant = db.getTenantById(tenantId);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Active tenant not found");
    }
    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(409, "TENANT_ARCHIVED", "Suspended tenants cannot invite new members.");
    }
    if (officeRecord.status.toLowerCase() === "archived") {
      return errorResponse(404, "OFFICE_NOT_FOUND", "Active office not found in this tenant");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOfficeInvitationRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { email, roleId } = parsedBody.data;
    const normalizedEmail = email.trim().toLowerCase();

    let officeRole: { id: string; key?: string; name: string; isSystem?: boolean } | null = null;
    if (roleId) {
      const matched = db.getOfficeRoles(officeRecord.id, tenantId).find((r) => r.id === roleId);
      if (matched) {
        if (isOwnerRole(matched)) return ownerRoleAssignmentRefusal();
        officeRole = matched;
      } else {
        const isTenantRole = db
          .getTenantStudioRoles(tenantId)
          .some((r) => r.id === roleId && r.scopeType === "tenant");
        const isOtherOfficeRole = db
          .getOfficesByTenant(tenantId)
          .some(
            (o) =>
              o.id !== officeRecord.id &&
              db.getOfficeRoles(o.id, tenantId).some((r) => r.id === roleId)
          );
        if (isTenantRole || isOtherOfficeRole) {
          return errorResponse(
            403,
            "CROSS_OFFICE_ROLE_DENIED",
            "That role does not belong to this office"
          );
        }
        return errorResponse(404, "ROLE_NOT_FOUND", "Office role not found");
      }
    }

    const existingMember = db
      .getTenantMembers(tenantId)
      .find((m) => m.user.email.trim().toLowerCase() === normalizedEmail);
    if (existingMember) {
      if ((existingMember.status ?? "Active").trim().toLowerCase() !== "active") {
        return errorResponse(
          403,
          "TENANT_MEMBERSHIP_INACTIVE",
          "An inactive membership with this email exists in this tenant"
        );
      }
      const existingAssignment = db.data.officeStaff.find(
        (s) =>
          s.officeId === officeRecord.id &&
          s.userId === existingMember.userId &&
          s.status.toLowerCase() !== "revoked"
      );
      if (existingAssignment) {
        return errorResponse(
          409,
          "OFFICE_MEMBER_ALREADY_EXISTS",
          "This person is already a member of the office"
        );
      }
    }

    const pending = findPendingOfficeInvitationByEmail(db, tenantId, officeRecord.id, normalizedEmail);
    if (pending) {
      if (!isInvitationExpired(pending.dto)) {
        return errorResponse(
          409,
          "INVITATION_ALREADY_PENDING",
          `A pending invitation already exists for ${email}.`
        );
      }
      revokeInvitationRecord(pending);
    }

    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const created: TenantInvitationDto = {
      id: uuidV7(),
      tenantId,
      email: email.trim(),
      roleId: null,
      roleKey: null,
      roleName: null,
      officeId: officeRecord.id,
      officeName: officeRecord.name,
      officeRoleId: officeRole?.id ?? null,
      officeRoleKey: officeRole
        ? (officeRole.key ?? officeRole.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"))
        : null,
      status: "pending",
      expiresAt: expires.toISOString(),
      acceptedAt: null,
      revokedAt: null,
      createdAt: now.toISOString(),
    };

    addInvitationRecord(db, created, { officeRoleName: officeRole?.name ?? null });
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.delete(`${OFFICE_INVITATIONS_PATH}/:invitationId`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { tenantId, officeRecord } = resolved;
    const officeScope = { type: "office" as const, tenantId, officeId: officeRecord.id };
    if (!allows(db, "office.member.add", officeScope)) return forbidden();

    const parsedInv = UuidV7Schema.safeParse(params.invitationId);
    if (!parsedInv.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid invitation id", [
        { field: "invitationId", message: "Expected a UUIDv7 invitation id" },
      ]);
    }

    const record = findInvitationById(db, tenantId, parsedInv.data);
    if (!record || !isOfficeInvitation(record, officeRecord.id)) {
      return errorResponse(404, "INVITATION_NOT_FOUND", "Invitation not found");
    }
    if (record.dto.status !== "pending") {
      return errorResponse(
        409,
        "INVITATION_NOT_PENDING",
        `Cannot revoke an invitation with status "${record.dto.status}".`
      );
    }

    revokeInvitationRecord(record);
    notifyMockDbChanged();
    return HttpResponse.json({ id: record.dto.id, status: "revoked" as const });
  }),
];
