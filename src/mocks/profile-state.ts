import {
  PROFILE_ERROR_CODES as CODES,
  ProfileContextQuerySchema,
  type PersonalAppearanceOverrideDto,
  type ProfileContextQuery,
  type ProfileDto,
  type ProfileWorkspace,
  type ThemeColorMode,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { routes } from "@/lib/routes";
import { SEED_IDS } from "@/lib/seed-ids";
import { PLATFORM_SCOPE_ID } from "@/lib/theme-governance";
import type { PanelUserInfo, Tenant, WorkspaceId } from "@/lib/types";
import { buildWorkspaceContext, getPanelUserInfo } from "@/lib/workspace-config";
import { errorResponse, validationErrorResponse } from "./http";
import { nowIso, searchParams } from "./office-state";

const PANEL_OVERRIDES_STORAGE_KEY = "qrew_panel_user_overrides";
export const DEFAULT_PHONE = "+880 1712-345678";
export const DEFAULT_ADDRESS = "Gulshan-2, Dhaka";
export const DEFAULT_BIO =
  "Managing platform infrastructure, multi-tenant organizations, and system permissions.";

const TENANT_APPEARANCE_WORKSPACES = new Set<ProfileWorkspace>([
  "tenant",
  "tenant-landing",
  "tenant-super-admin",
  "office",
  "office-admin",
  "department",
  "member",
]);

export interface TwoFactorStateRecord {
  enabled: boolean;
  pendingEnrollmentId?: string;
  pendingSecret?: string;
  pendingExpiresAt?: string;
  backupCodes: string[];
  updatedAt: string;
}

export interface UserAppearanceState {
  globalMode: ThemeColorMode | null;
  byScope: Map<string, PersonalAppearanceOverrideDto>;
  updatedAt: string;
}

export interface ProfileMockDbState {
  overridesByWorkspace: Map<string, Partial<PanelUserInfo> & { updatedAt: string }>;
  passwordsByUserId: Map<string, string>;
  twoFactorByKey: Map<string, TwoFactorStateRecord>;
  appearanceByUserId: Map<string, UserAppearanceState>;
}

const profileStateByDb = new WeakMap<DataStore, ProfileMockDbState>();

export function getProfileState(db: DataStore): ProfileMockDbState {
  let state = profileStateByDb.get(db);
  if (!state) {
    state = {
      overridesByWorkspace: new Map(),
      passwordsByUserId: new Map(),
      twoFactorByKey: new Map(),
      appearanceByUserId: new Map(),
    };
    profileStateByDb.set(db, state);
  }
  return state;
}

export function defaultAppearanceOverride(): PersonalAppearanceOverrideDto {
  return { presetId: null, customPresets: [], customRules: [], useCustomRules: false };
}

export function getUserAppearanceState(
  state: ProfileMockDbState,
  userId: string,
): UserAppearanceState {
  let entry = state.appearanceByUserId.get(userId);
  if (!entry) {
    entry = { globalMode: null, byScope: new Map(), updatedAt: nowIso() };
    state.appearanceByUserId.set(userId, entry);
  }
  return entry;
}

export function generateRuntimeBase32Secret(length = 16): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  let raw = "";
  for (let i = 0; i < length; i += 1) raw += alphabet[bytes[i] % alphabet.length];
  return raw;
}

export function formatBase32Groups(raw: string): string {
  return raw.match(/.{1,4}/g)?.join(" ") ?? raw;
}

export function generateRuntimeBackupCodes(count = 8): string[] {
  const bytes = new Uint32Array(count);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < count; i += 1) bytes[i] = Math.floor(Math.random() * 100_000_000);
  }
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const digits = String(bytes[i] % 100_000_000).padStart(8, "0");
    codes.push(`${digits.slice(0, 4)}-${digits.slice(4, 8)}`);
  }
  return codes;
}

function readBrowserOverrides(): Record<string, Partial<PanelUserInfo>> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(
      window.localStorage.getItem(PANEL_OVERRIDES_STORAGE_KEY) || "{}",
    ) as Record<string, Partial<PanelUserInfo>>;
  } catch {
    return {};
  }
}

export function writeBrowserOverride(workspace: string, patch: Partial<PanelUserInfo>): void {
  if (typeof window === "undefined") return;
  try {
    const current = readBrowserOverrides();
    current[workspace] = { ...(current[workspace] || {}), ...patch };
    window.localStorage.setItem(PANEL_OVERRIDES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function removeBrowserOverride(workspace: string): void {
  if (typeof window === "undefined") return;
  try {
    const current = readBrowserOverrides();
    delete current[workspace];
    window.localStorage.setItem(PANEL_OVERRIDES_STORAGE_KEY, JSON.stringify(current));
    [
      "qrew_profile_name",
      "qrew_profile_email",
      "qrew_profile_phone",
      "qrew_profile_address",
      "qrew_profile_bio",
      "qrew_user_avatar_url",
    ].forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

function readBrowser2FAFlag(email: string, workspace: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(`qrew_2fa_${email}`) === "true" ||
      window.localStorage.getItem(`qrew_2fa_${workspace}`) === "true"
    );
  } catch {
    return false;
  }
}

export function writeBrowser2FAFlag(email: string, workspace: string, enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    const key = `qrew_2fa_${email || workspace}`;
    if (enabled) window.localStorage.setItem(key, "true");
    else window.localStorage.removeItem(key);
    writeBrowserOverride(workspace, { twoFactorEnabled: enabled });
  } catch {
    // Ignore storage errors
  }
}

export interface ResolvedProfileContext {
  query: ProfileContextQuery;
  workspace: ProfileWorkspace;
  workspaceTitle: string;
  backHref: string;
  actorUserId: string;
  tenant: Tenant | null;
  scopeId: string;
  panelUser: PanelUserInfo;
  hasCustomOverrides: boolean;
  updatedAt: string;
}

function resolveNavigationTarget(
  ws: ProfileWorkspace,
  ctx: ReturnType<typeof buildWorkspaceContext>,
): { workspaceTitle: string; backHref: string } {
  if (ws === "qrew-account") {
    return { workspaceTitle: "Qrew Account Hub", backHref: routes.account("hub") };
  }
  if (ws === "super-admin") {
    return { workspaceTitle: "Super Admin", backHref: routes.superAdmin("overview") };
  }
  if (ws === "tenant") {
    return { workspaceTitle: "Tenant Panel", backHref: routes.tenant(ctx.tenantSlug, "overview") };
  }
  if (ws === "tenant-super-admin") {
    return {
      workspaceTitle: "Tenant Super Admin",
      backHref: routes.tenantSuperAdmin(ctx.tenantSlug, "overview"),
    };
  }
  if (ws === "office") {
    return {
      workspaceTitle: "Office Workspace",
      backHref: routes.office(ctx.tenantSlug, ctx.officeSlug, "dashboard"),
    };
  }
  if (ws === "office-admin") {
    return {
      workspaceTitle: "Office Admin",
      backHref: routes.officeAdmin(ctx.tenantSlug, ctx.officeSlug, "overview"),
    };
  }
  if (ws === "office-config") {
    return {
      workspaceTitle: "Office Config",
      backHref: routes.officeConfig(ctx.tenantSlug, ctx.officeSlug, "overview"),
    };
  }
  if (ws === "ui-components") {
    return { workspaceTitle: "UI Components", backHref: routes.uiComponents("design-system") };
  }
  if (ws === "department") {
    return { workspaceTitle: "Department", backHref: routes.department(ctx.deptId, "overview") };
  }
  if (ws === "member") {
    return { workspaceTitle: "Member Workspace", backHref: routes.member(ctx.userId, "overview") };
  }
  return { workspaceTitle: "Platform Admin", backHref: routes.platform("overview") };
}

function resolveActorUserId(
  db: DataStore,
  ws: ProfileWorkspace,
  ctx: ReturnType<typeof buildWorkspaceContext>,
  explicitUserId?: string,
): string {
  if (explicitUserId) return explicitUserId;
  if (ws === "qrew-account") return db.getAccountHolderUser().id;
  if (ws === "member") return ctx.userId;
  if (ws === "tenant" || ws === "tenant-super-admin") {
    const ownerEmail = ctx.tenant?.ownerEmail?.toLowerCase();
    const matched = ownerEmail
      ? db.data.users.find((u) => u.email.toLowerCase() === ownerEmail)
      : undefined;
    return matched?.id ?? SEED_IDS.user.rafiq;
  }
  if (ws === "office" || ws === "office-admin" || ws === "office-config" || ws === "department") {
    return SEED_IDS.user.jack;
  }
  return db.data.currentUser.id || SEED_IDS.user.sakib;
}

export function resolveProfileContext(
  db: DataStore,
  request: Request,
  options: { tenantNotFoundCode?: "PROFILE_NOT_FOUND" | "TENANT_NOT_FOUND" } = {},
): { resolved: ResolvedProfileContext } | { response: Response } {
  const rawQuery = searchParams(request);
  const parsed = ProfileContextQuerySchema.safeParse({
    ...(rawQuery.workspace ? { workspace: rawQuery.workspace } : {}),
    ...(rawQuery.tenantId ? { tenantId: rawQuery.tenantId } : {}),
    ...(rawQuery.officeId ? { officeId: rawQuery.officeId } : {}),
    ...(rawQuery.deptId ? { deptId: rawQuery.deptId } : {}),
    ...(rawQuery.userId ? { userId: rawQuery.userId } : {}),
  });

  if (!parsed.success) {
    return { response: validationErrorResponse(parsed.error, "Invalid profile context parameters") };
  }

  const query = parsed.data;
  if (query.tenantId) {
    const foundTenant = db
      .getTenants()
      .find((t) => t.id.toLowerCase() === query.tenantId?.toLowerCase());
    if (!foundTenant) {
      return {
        response: errorResponse(
          404,
          options.tenantNotFoundCode ?? CODES.profileNotFound,
          options.tenantNotFoundCode === "TENANT_NOT_FOUND"
            ? "Tenant not found"
            : "Profile tenant context not found",
        ),
      };
    }
  }

  if (query.userId && !db.getUserById(query.userId)) {
    return { response: errorResponse(404, CODES.profileNotFound, "Profile user not found") };
  }

  const workspace: ProfileWorkspace = query.workspace ?? "platform";
  const ctx = buildWorkspaceContext(db, workspace as WorkspaceId, "profile", {
    tenantId: query.tenantId,
    officeId: query.officeId,
    deptId: query.deptId,
    userId: query.userId,
  });

  const state = getProfileState(db);
  const browserOverrides = readBrowserOverrides();
  const stateOverride = state.overridesByWorkspace.get(workspace);
  const mergedOverrides: Record<string, Partial<PanelUserInfo>> = {
    ...browserOverrides,
    ...(stateOverride ? { [workspace]: stateOverride } : {}),
  };

  const panelUser = getPanelUserInfo(workspace as WorkspaceId, ctx, mergedOverrides);
  const { workspaceTitle, backHref } = resolveNavigationTarget(workspace, ctx);
  const actorUserId = resolveActorUserId(db, workspace, ctx, query.userId);
  const tenant = TENANT_APPEARANCE_WORKSPACES.has(workspace) && ctx.tenant ? ctx.tenant : null;

  return {
    resolved: {
      query,
      workspace,
      workspaceTitle,
      backHref,
      actorUserId,
      tenant,
      scopeId: tenant ? tenant.id : PLATFORM_SCOPE_ID,
      panelUser,
      hasCustomOverrides: Boolean(stateOverride || browserOverrides[workspace]),
      updatedAt: stateOverride?.updatedAt ?? nowIso(),
    },
  };
}

export function getOrInitTwoFactorRecord(
  state: ProfileMockDbState,
  resolved: ResolvedProfileContext,
): TwoFactorStateRecord {
  const key = `${resolved.workspace}:${resolved.actorUserId}`;
  let record = state.twoFactorByKey.get(key);
  if (!record) {
    const browserEnabled =
      Boolean(resolved.panelUser.twoFactorEnabled) ||
      readBrowser2FAFlag(resolved.panelUser.email, resolved.workspace);
    record = {
      enabled: browserEnabled,
      backupCodes: browserEnabled ? generateRuntimeBackupCodes() : [],
      updatedAt: nowIso(),
    };
    state.twoFactorByKey.set(key, record);
  }
  return record;
}

export function toProfileDto(db: DataStore, resolved: ResolvedProfileContext): ProfileDto {
  const state = getProfileState(db);
  const twoFa = getOrInitTwoFactorRecord(state, resolved);
  const u = resolved.panelUser;

  return {
    id: resolved.actorUserId,
    name: u.name,
    email: u.email,
    phone: u.phone ?? DEFAULT_PHONE,
    address: u.address || DEFAULT_ADDRESS,
    bio: u.bio ?? DEFAULT_BIO,
    role: u.role,
    operationalStatus: "Active • Operational",
    avatar: u.avatar || u.name.charAt(0).toUpperCase() || "U",
    avatarBg: u.avatarBg || "var(--accent-default)",
    photo: u.photo ? u.photo : null,
    twoFactorEnabled: twoFa.enabled,
    hasCustomOverrides: resolved.hasCustomOverrides,
    navigation: {
      workspace: resolved.workspace,
      workspaceTitle: resolved.workspaceTitle,
      backHref: resolved.backHref,
      tenantId: resolved.tenant ? resolved.tenant.id : null,
      tenantName: resolved.tenant ? resolved.tenant.name : null,
      scopeId: resolved.scopeId,
    },
    updatedAt: resolved.updatedAt,
  };
}
