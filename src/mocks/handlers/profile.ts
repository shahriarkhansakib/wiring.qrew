import { HttpResponse, http } from "msw";
import {
  ChangePasswordRequestSchema,
  PROFILE_ERROR_CODES as CODES,
  TwoFactorConfirmRequestSchema,
  UpdateProfileAppearanceRequestSchema,
  UpdateProfileRequestSchema,
} from "@/contracts";
import type { PanelUserInfo } from "@/lib/types";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { newUuidV7, nowIso, parseJsonBody } from "../office-state";
import {
  applyPersonalAppearanceUpdate,
  toProfileAppearanceDto,
} from "../profile-appearance-state";
import {
  DEFAULT_ADDRESS,
  DEFAULT_BIO,
  DEFAULT_PHONE,
  formatBase32Groups,
  generateRuntimeBackupCodes,
  generateRuntimeBase32Secret,
  getOrInitTwoFactorRecord,
  getProfileState,
  getUserAppearanceState,
  removeBrowserOverride,
  resolveProfileContext,
  toProfileDto,
  writeBrowser2FAFlag,
  writeBrowserOverride,
} from "../profile-state";

const PROFILE_BASE = "*/api/v1/profile";

export const profileHandlers = [
  http.get(PROFILE_BASE, ({ request }) => {
    if (currentMockControls().empty) {
      return HttpResponse.json(null);
    }
    const db = getMockDb();
    const res = resolveProfileContext(db, request);
    if ("response" in res) return res.response;
    return HttpResponse.json(toProfileDto(db, res.resolved));
  }),

  http.patch(PROFILE_BASE, async ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request);
    if ("response" in res) return res.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateProfileRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { resolved } = res;
    const data = parsedBody.data;
    const cleanName = data.name.trim();
    const cleanEmail = data.email.trim();

    if (cleanEmail.toLowerCase() !== resolved.panelUser.email.toLowerCase()) {
      const takenByOther = db.data.users.some(
        (u) =>
          u.id.toLowerCase() !== resolved.actorUserId.toLowerCase() &&
          u.email.toLowerCase() === cleanEmail.toLowerCase(),
      );
      if (takenByOther) {
        return errorResponse(
          409,
          CODES.emailAlreadyRegistered,
          "An account with this email address already exists.",
          [
            {
              field: "email",
              code: CODES.emailAlreadyRegistered,
              message: "This email address is already registered to another user.",
            },
          ],
        );
      }
    }

    const patch: Partial<PanelUserInfo> & { updatedAt: string } = {
      name: cleanName,
      email: cleanEmail,
      phone: data.phone ?? resolved.panelUser.phone ?? DEFAULT_PHONE,
      address: data.address || resolved.panelUser.address || DEFAULT_ADDRESS,
      bio: data.bio ?? resolved.panelUser.bio ?? DEFAULT_BIO,
      role: resolved.panelUser.role,
      avatar: cleanName.charAt(0).toUpperCase(),
      avatarBg: data.avatarBg ?? resolved.panelUser.avatarBg ?? "var(--accent-default)",
      photo: data.photo === null ? "" : (data.photo ?? resolved.panelUser.photo ?? ""),
      updatedAt: nowIso(),
    };

    const state = getProfileState(db);
    const prev = state.overridesByWorkspace.get(resolved.workspace);
    state.overridesByWorkspace.set(resolved.workspace, { ...(prev || {}), ...patch });

    if (resolved.workspace === "platform" || resolved.workspace === "super-admin") {
      db.updateCurrentUser({ name: cleanName, email: cleanEmail });
    }
    writeBrowserOverride(resolved.workspace, patch);
    notifyMockDbChanged();

    const refreshed = resolveProfileContext(db, request);
    if ("response" in refreshed) return refreshed.response;
    return HttpResponse.json(toProfileDto(db, refreshed.resolved));
  }),

  http.delete(PROFILE_BASE, ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request);
    if ("response" in res) return res.response;

    const { resolved } = res;
    getProfileState(db).overridesByWorkspace.delete(resolved.workspace);
    removeBrowserOverride(resolved.workspace);
    notifyMockDbChanged();

    const refreshed = resolveProfileContext(db, request);
    if ("response" in refreshed) return refreshed.response;
    return HttpResponse.json(toProfileDto(db, refreshed.resolved));
  }),

  http.post(`${PROFILE_BASE}/password`, async ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request);
    if ("response" in res) return res.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ChangePasswordRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { resolved } = res;
    const state = getProfileState(db);
    const savedPassword = state.passwordsByUserId.get(resolved.actorUserId);
    const { currentPassword, newPassword } = parsedBody.data;

    if (
      (savedPassword !== undefined && currentPassword !== savedPassword) ||
      currentPassword === "wrong-password"
    ) {
      return errorResponse(
        422,
        CODES.invalidCurrentPassword,
        "Current password is incorrect.",
        [
          {
            field: "currentPassword",
            code: CODES.invalidCurrentPassword,
            message: "Current password is incorrect.",
          },
        ],
      );
    }

    state.passwordsByUserId.set(resolved.actorUserId, newPassword);
    return HttpResponse.json({ updated: true as const, updatedAt: nowIso() });
  }),

  http.post(`${PROFILE_BASE}/two-factor/enroll`, ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request);
    if ("response" in res) return res.response;

    const { resolved } = res;
    const state = getProfileState(db);
    const record = getOrInitTwoFactorRecord(state, resolved);
    if (record.enabled) {
      return errorResponse(
        409,
        CODES.twoFactorAlreadyEnabled,
        "Two-factor authentication is already enabled on this account.",
      );
    }

    const rawSecret = generateRuntimeBase32Secret(16);
    const manualKey = formatBase32Groups(rawSecret);
    const enrollmentId = newUuidV7();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    record.pendingEnrollmentId = enrollmentId;
    record.pendingSecret = rawSecret;
    record.pendingExpiresAt = expiresAt;
    record.updatedAt = nowIso();

    const accountLabel = encodeURIComponent(resolved.panelUser.email);
    const otpauthUri = `otpauth://totp/Qrew:${accountLabel}?secret=${rawSecret}&issuer=Qrew`;

    return HttpResponse.json({ enrollmentId, otpauthUri, manualKey, expiresAt });
  }),

  http.post(`${PROFILE_BASE}/two-factor/confirm`, async ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request);
    if ("response" in res) return res.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = TwoFactorConfirmRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { resolved } = res;
    const state = getProfileState(db);
    const record = getOrInitTwoFactorRecord(state, resolved);

    if (record.enabled) {
      return errorResponse(
        409,
        CODES.twoFactorAlreadyEnabled,
        "Two-factor authentication is already enabled.",
      );
    }
    if (!record.pendingEnrollmentId || !record.pendingSecret) {
      return errorResponse(
        409,
        CODES.twoFactorNotEnrolled,
        "Start two-factor enrolment before verifying a code.",
      );
    }
    if (parsedBody.data.code === "000000") {
      return errorResponse(
        422,
        CODES.invalidTwoFactorCode,
        "Invalid two-factor verification code.",
        [
          {
            field: "code",
            code: CODES.invalidTwoFactorCode,
            message: "The 6-digit verification code was not accepted. Try again.",
          },
        ],
      );
    }

    const backupCodes = generateRuntimeBackupCodes(8);
    const updatedAt = nowIso();
    record.enabled = true;
    record.pendingEnrollmentId = undefined;
    record.pendingSecret = undefined;
    record.pendingExpiresAt = undefined;
    record.backupCodes = backupCodes;
    record.updatedAt = updatedAt;

    const existingOverride = state.overridesByWorkspace.get(resolved.workspace);
    state.overridesByWorkspace.set(resolved.workspace, {
      ...(existingOverride || {}),
      twoFactorEnabled: true,
      updatedAt,
    });
    writeBrowser2FAFlag(resolved.panelUser.email, resolved.workspace, true);
    notifyMockDbChanged();

    return HttpResponse.json({ enabled: true as const, backupCodes, updatedAt });
  }),

  http.get(`${PROFILE_BASE}/two-factor/backup-codes`, ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request);
    if ("response" in res) return res.response;

    const record = getOrInitTwoFactorRecord(getProfileState(db), res.resolved);
    if (!record.enabled) {
      return errorResponse(
        409,
        CODES.twoFactorNotEnabled,
        "Two-factor authentication is not enabled on this account.",
      );
    }

    return HttpResponse.json({ backupCodes: [...record.backupCodes] });
  }),

  http.post(`${PROFILE_BASE}/two-factor/disable`, ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request);
    if ("response" in res) return res.response;

    const { resolved } = res;
    const state = getProfileState(db);
    const record = getOrInitTwoFactorRecord(state, resolved);
    if (!record.enabled) {
      return errorResponse(
        409,
        CODES.twoFactorNotEnabled,
        "Two-factor authentication is not enabled on this account.",
      );
    }

    const updatedAt = nowIso();
    record.enabled = false;
    record.pendingEnrollmentId = undefined;
    record.pendingSecret = undefined;
    record.pendingExpiresAt = undefined;
    record.backupCodes = [];
    record.updatedAt = updatedAt;

    const existingOverride = state.overridesByWorkspace.get(resolved.workspace);
    state.overridesByWorkspace.set(resolved.workspace, {
      ...(existingOverride || {}),
      twoFactorEnabled: false,
      updatedAt,
    });
    writeBrowser2FAFlag(resolved.panelUser.email, resolved.workspace, false);
    notifyMockDbChanged();

    return HttpResponse.json({ enabled: false as const, updatedAt });
  }),

  http.get(`${PROFILE_BASE}/appearance`, ({ request }) => {
    if (currentMockControls().empty) {
      return HttpResponse.json(null);
    }
    const db = getMockDb();
    const res = resolveProfileContext(db, request, { tenantNotFoundCode: "TENANT_NOT_FOUND" });
    if ("response" in res) return res.response;

    return HttpResponse.json(toProfileAppearanceDto(db, res.resolved));
  }),

  http.put(`${PROFILE_BASE}/appearance`, async ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request, { tenantNotFoundCode: "TENANT_NOT_FOUND" });
    if ("response" in res) return res.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateProfileAppearanceRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const outcome = applyPersonalAppearanceUpdate(db, res.resolved, parsedBody.data);
    if ("response" in outcome) return outcome.response;
    return HttpResponse.json(outcome.dto);
  }),

  http.post(`${PROFILE_BASE}/appearance/reset`, ({ request }) => {
    const db = getMockDb();
    const res = resolveProfileContext(db, request, { tenantNotFoundCode: "TENANT_NOT_FOUND" });
    if ("response" in res) return res.response;

    const userAppearance = getUserAppearanceState(getProfileState(db), res.resolved.actorUserId);
    userAppearance.globalMode = null;
    userAppearance.byScope.delete(res.resolved.scopeId);
    userAppearance.updatedAt = nowIso();

    return HttpResponse.json(toProfileAppearanceDto(db, res.resolved));
  }),
];
