import type { DataStore } from "./data-store";
import { terms } from "./terms";
import type { OfficeSlug, TenantSlug } from "./slugs";
import type { PanelUserInfo, WorkspaceId } from "./types";
import type { WorkspaceRuntimeContext } from "./workspace-config";

/** The signed-in person, from the API session (`http` mode). Absent in mock mode. */
export interface ShellIdentity {
  name: string;
  email: string;
  /** The role on this route's office or organization; absent on account and platform routes. */
  roleName?: string;
}

export function getInitials(name: string, fallback = ""): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join("") || fallback
  );
}

export function landingTitle(tenant: { name: string } | null, domain: string): string {
  const name = tenant ? tenant.name : terms.Tenant;
  return domain ? `Go to ${name} Landing Page (${domain})` : `Go to ${name} Landing Page`;
}

/**
 * Fixed role labels for account and platform routes. Tenant and office roles come from the API
 * (`ShellIdentity.roleName`); without one there is no label rather than a guessed one.
 */
export const HTTP_ROLE_LABELS: Partial<Record<WorkspaceId, string>> = {
  "qrew-account": "Qrew Account",
  platform: "Platform Admin",
  "super-admin": "Super Admin",
};

/** `http` mode: the session user, never a store record or a locally saved override. */
export function getHttpPanelUserInfo(
  workspace: WorkspaceId,
  identity?: ShellIdentity | null
): PanelUserInfo {
  const name = identity?.name ?? "";
  const email = identity?.email ?? "";
  return {
    name,
    role: identity?.roleName ?? HTTP_ROLE_LABELS[workspace] ?? "",
    email,
    address: "",
    avatar: getInitials(name, email.charAt(0).toUpperCase()),
    avatarBg: "var(--accent-default)",
  };
}

/**
 * Strict context (default in http mode): only what the route resolved. No seed ids, no
 * first-tenant or first-office fallback, so nothing from another record leaks into links or the
 * shell.
 */
export function buildStrictWorkspaceContext(
  store: DataStore,
  workspace: WorkspaceId,
  view: string,
  ids: { tenantId?: string; officeId?: string; deptId?: string; userId?: string },
  identity: ShellIdentity | null
): WorkspaceRuntimeContext {
  const tenant = ids.tenantId ? store.getTenantById(ids.tenantId) : null;
  const found = ids.officeId ? store.getOfficeById(ids.officeId) : null;
  const office = found && tenant && found.tenantId === tenant.id ? found : null;
  const dept = ids.deptId ? store.getDepartmentById(ids.deptId) : null;
  return {
    store,
    workspace,
    view,
    identity,
    tenantId: tenant?.id ?? "",
    officeId: office?.id ?? "",
    deptId: dept?.id ?? "",
    userId: ids.userId ?? "",
    tenantSlug: (tenant?.slug ?? "") as TenantSlug,
    officeSlug: (office?.slug ?? "") as OfficeSlug,
    tenant,
    office,
    dept,
  };
}
