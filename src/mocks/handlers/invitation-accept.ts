import { HttpResponse } from "msw";
import {
  AUTH_ERROR_CODES,
  type AcceptInvitationResponseDto,
  type InvitationPreviewDto,
  type InvitationStatus,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import type { Tenant } from "@/lib/types";
import { notifyMockDbChanged } from "../db";
import { errorResponse } from "../http";
import {
  acceptInvitationRecord,
  findInvitationByToken,
  isInvitationExpired,
  type MockInvitationRecord,
} from "../invitations-state";
import { findRoleByName } from "../office-role-mappers";
import {
  getCredentialsMap,
  MOCK_ACCEPTED_INVITATION_TOKEN,
  MOCK_EXPIRED_INVITATION_TOKEN,
  MOCK_REVOKED_INVITATION_TOKEN,
  MOCK_VALID_INVITATION_TOKEN,
} from "./auth-helpers";

/** Handles `GET /api/v1/t/:tenantSlug/invitations/preview?token=...`. */
export function handleInvitationPreview(params: {
  readonly db: DataStore;
  readonly tenant: Tenant;
  readonly token: string;
}): Response {
  const { db, tenant, token } = params;
  if (!token) {
    return errorResponse(422, "VALIDATION_ERROR", "Invitation token is required.");
  }

  const dynamicRecord = findInvitationByToken(db, tenant.id, token);
  if (dynamicRecord) {
    const effectiveStatus: InvitationStatus =
      dynamicRecord.dto.status === "pending" && isInvitationExpired(dynamicRecord.dto)
        ? "expired"
        : dynamicRecord.dto.status;
    const preview: InvitationPreviewDto = {
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      email: dynamicRecord.dto.email,
      roleName: dynamicRecord.dto.roleName ?? dynamicRecord.officeRoleName ?? "Member",
      officeName: dynamicRecord.dto.officeName,
      status: effectiveStatus,
      expiresAt: dynamicRecord.dto.expiresAt,
    };
    return HttpResponse.json(preview);
  }

  const previewStatusByToken: Record<string, InvitationStatus> = {
    [MOCK_VALID_INVITATION_TOKEN]: "pending",
    [MOCK_ACCEPTED_INVITATION_TOKEN]: "accepted",
    [MOCK_EXPIRED_INVITATION_TOKEN]: "expired",
    [MOCK_REVOKED_INVITATION_TOKEN]: "revoked",
  };
  const status = previewStatusByToken[token];
  if (!status) {
    return errorResponse(
      404,
      AUTH_ERROR_CODES.invitationInvalid,
      "This invitation link is invalid or has already been used.",
    );
  }

  const offices = db.data.offices.filter((office) => office.tenantId === tenant.id);
  const preview: InvitationPreviewDto = {
    tenantId: tenant.id,
    tenantName: tenant.name,
    tenantSlug: tenant.slug,
    email: "invited.staff@qrew.demo",
    roleName: "Operations Specialist",
    officeName: offices[0]?.name ?? null,
    status,
    expiresAt:
      status === "expired"
        ? new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
  return HttpResponse.json(preview);
}

/** Handles dynamic tenant/office invitation acceptance created through the mock API. */
export function handleDynamicInvitationAccept(params: {
  readonly db: DataStore;
  readonly tenant: Tenant;
  readonly record: MockInvitationRecord;
  readonly name?: string;
  readonly password?: string;
}): Response {
  const { db, tenant, record, name, password } = params;

  if (record.dto.status !== "pending") {
    return errorResponse(
      409,
      "INVITATION_UNAVAILABLE",
      `Invitation is already ${record.dto.status}`
    );
  }
  if (isInvitationExpired(record.dto)) {
    return errorResponse(409, "INVITATION_EXPIRED", "Invitation has expired");
  }

  const normalizedEmail = record.dto.email.trim().toLowerCase();
  const existingMember = db
    .getTenantMembers(tenant.id)
    .find((m) => m.user.email.trim().toLowerCase() === normalizedEmail);

  if (existingMember) {
    if (!record.dto.officeId) {
      return errorResponse(
        409,
        "MEMBER_ALREADY_EXISTS",
        "An account with this email already exists in this tenant"
      );
    }
    if ((existingMember.status ?? "Active").trim().toLowerCase() !== "active") {
      return errorResponse(
        403,
        "TENANT_MEMBERSHIP_INACTIVE",
        "Your tenant membership is not active"
      );
    }
    const office = db
      .getOfficesByTenant(tenant.id)
      .find((o) => o.id === record.dto.officeId);
    if (!office || office.status.toLowerCase() === "archived") {
      return errorResponse(404, "OFFICE_NOT_FOUND", "Active office not found in this tenant");
    }
    let staff = db.data.officeStaff.find(
      (s) => s.officeId === office.id && s.userId === existingMember.userId
    );
    if (staff && staff.status.toLowerCase() !== "revoked") {
      return errorResponse(
        409,
        "OFFICE_MEMBER_ALREADY_EXISTS",
        "This person is already a member of the office"
      );
    }
    if (!staff) {
      const added = db.addOfficeStaff(office.id, {
        userId: existingMember.userId,
        officeRole: record.officeRoleName ?? "",
      });
      staff = db.data.officeStaff.find((s) => s.id === added.id)!;
    } else {
      staff.status = "Active";
      staff.officeRole = record.officeRoleName ?? "";
      staff.customRoleIds = [];
      db.save();
    }
    acceptInvitationRecord(record);
    notifyMockDbChanged();

    const tenantRoles = db
      .getTenantStudioRoles(tenant.id)
      .filter((r) => r.scopeType === "tenant");
    const matchedTenantRole = findRoleByName(tenantRoles, existingMember.tenantRole);
    const existingRoleKey = existingMember.tenantRole.trim()
      ? (matchedTenantRole?.key ??
        existingMember.tenantRole.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_"))
      : null;
    const isOwner =
      existingRoleKey === "tenant_owner" ||
      tenant.ownerEmail.toLowerCase() === existingMember.user.email.toLowerCase();

    const response: AcceptInvitationResponseDto = {
      invitationId: record.dto.id,
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      membershipId: existingMember.id,
      roleKey: existingRoleKey,
      officeId: office.id,
      officeAssignmentId: staff.id,
      accountType: isOwner ? "universal" : "tenant_local",
      defaultRedirectPath: `/t/${tenant.slug}/offices/${office.id}`,
    };
    return HttpResponse.json(response);
  }

  const trimmedName = name?.trim() ?? "";
  if (trimmedName.length < 2 || !password) {
    const details: Array<{ field: string; message: string }> = [];
    if (trimmedName.length < 2) {
      details.push({ field: "name", message: "Name is required to create a new account" });
    }
    if (!password) {
      details.push({
        field: "password",
        message: "Password is required to create a new account",
      });
    }
    return errorResponse(
      422,
      "VALIDATION_ERROR",
      "Name and password are required to create a new account",
      details
    );
  }

  const targetOffice = record.dto.officeId
    ? db.getOfficesByTenant(tenant.id).find((o) => o.id === record.dto.officeId)
    : null;
  if (record.dto.officeId && (!targetOffice || targetOffice.status.toLowerCase() === "archived")) {
    return errorResponse(404, "OFFICE_NOT_FOUND", "Active office not found in this tenant");
  }

  const createdMember = db.addTenantMember(tenant.id, {
    name: trimmedName,
    email: record.dto.email,
    tenantRole: record.dto.roleName ?? "",
  });
  getCredentialsMap(db).set(normalizedEmail, password);

  let officeAssignmentId: string | null = null;
  if (targetOffice) {
    const addedStaff = db.addOfficeStaff(targetOffice.id, {
      userId: createdMember.userId,
      officeRole: record.officeRoleName ?? "",
    });
    officeAssignmentId = addedStaff.id;
  }

  acceptInvitationRecord(record);
  const isOfficeOnly = !record.dto.roleId && Boolean(targetOffice);
  if (isOfficeOnly) {
    db.setCurrentUser(createdMember.userId);
  }
  notifyMockDbChanged();

  const response: AcceptInvitationResponseDto = {
    invitationId: record.dto.id,
    tenantId: tenant.id,
    tenantName: tenant.name,
    tenantSlug: tenant.slug,
    membershipId: createdMember.id,
    roleKey: record.dto.roleKey,
    officeId: targetOffice?.id ?? null,
    officeAssignmentId,
    accountType: "tenant_local",
    defaultRedirectPath:
      isOfficeOnly && targetOffice
        ? `/t/${tenant.slug}/offices/${targetOffice.id}`
        : `/t/${tenant.slug}/sign-in`,
  };
  return HttpResponse.json(response);
}
