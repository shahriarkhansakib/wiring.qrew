import { API_MODE } from "@/api/config";
import type { DataStore } from "./data-store";
import { DEFAULT_CONTEXT_IDS } from "./routes";
import { SEED_IDS } from "./seed-ids";
import type { WorkspaceRuntimeContext } from "./workspace-config";

export function getTenantDomain(store: DataStore, tenantId?: string | null): string {
  // http mode never falls back to a seed tenant or another tenant's domain.
  if (API_MODE === "http") return store.getTenantById(tenantId)?.domain ?? "";
  const targetId = tenantId || DEFAULT_CONTEXT_IDS.tenantId;
  const tenant = store.getTenantById(targetId) || store.getTenants()[0];
  if (tenant && tenant.domain) return tenant.domain;
  return "sst.com";
}

export function getOfficeDomain(office?: { id?: string; name?: string } | null): string {
  const isMongla = Boolean(
    office && (office.id === SEED_IDS.office.mongla || (office.name && office.name.toLowerCase().includes("mongla")))
  );
  return isMongla ? "sst.mgl.com" : "sst.ctg.com";
}

export function getDomainBadge(
  ctx: WorkspaceRuntimeContext,
  options: { isProfile?: boolean; profileTab?: string } = {}
): { text: string; dotColor: string } {
  const { workspace, view, tenant, office } = ctx;
  const tenantName = tenant?.name ? tenant.name.toLowerCase() : "sst";
  const officeDomain = getOfficeDomain(office);

  if (options.isProfile) {
    const activeTab = options.profileTab || "profile";
    let domainText = `app.qrew.com/admin/setting/${activeTab}`;
    if (workspace === "qrew-account") {
      domainText = `app.qrew.com/account/setting/${activeTab}`;
    } else if (workspace === "super-admin") {
      domainText = `app.qrew.com/super-admin/setting/${activeTab}`;
    } else if (workspace === "tenant" || workspace === "tenant-super-admin") {
      domainText = `app.${tenantName}.com/tenants/setting/${activeTab}`;
    } else if (workspace === "office") {
      domainText = `${officeDomain}/office/setting/${activeTab}`;
    } else if (workspace === "office-admin") {
      domainText = `${officeDomain}/office-admin/setting/${activeTab}`;
    } else if (workspace === "office-config") {
      domainText = `app.qrew.com/office-config/setting/${activeTab}`;
    } else if (workspace === "docs") {
      domainText = `app.qrew.com/docs/setting/${activeTab}`;
    } else if (workspace === "department") {
      domainText = `${officeDomain}/department/setting/${activeTab}`;
    } else if (workspace === "member") {
      domainText = `${officeDomain}/member/setting/${activeTab}`;
    }
    return { text: `url: ${domainText}`, dotColor: "var(--accent-default)" };
  }

  let badgePath = "app.qrew.com/admin";
  if (workspace === "qrew-account") {
    const subPath = view === "tenants" ? "/tenants" : "/hub";
    badgePath = `app.qrew.com/account${subPath}`;
  } else if (workspace === "platform") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `app.qrew.com/admin${subPath}`;
  } else if (workspace === "super-admin") {
    const subPath = view ? `/${view}` : "/overview";
    badgePath = `app.qrew.com/super-admin${subPath}`;
  } else if (workspace === "tenant") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `app.${tenantName}.com${subPath}`;
  } else if (workspace === "tenant-super-admin") {
    const subPath = view ? `/${view}` : "/overview";
    badgePath = `app.${tenantName}.com/super-admin${subPath}`;
  } else if (workspace === "office-config") {
    const subPath = view ? `/${view}` : "";
    badgePath = `app.qrew.com/office-config${subPath}`;
  } else if (workspace === "docs") {
    const subPath = view ? `/${view}` : "";
    badgePath = `app.qrew.com/docs${subPath}`;
  } else if (workspace === "office") {
    const subPath = view && view !== "dashboard" && view !== "overview" ? `/${view}` : "";
    badgePath = `${officeDomain}${subPath}`;
  } else if (workspace === "office-admin") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `${officeDomain}/admin${subPath}`;
  } else if (workspace === "department") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `${officeDomain}/department${subPath}`;
  } else if (workspace === "member") {
    const subPath = view && view !== "overview" ? `/${view}` : "";
    badgePath = `${officeDomain}/member${subPath}`;
  }

  return { text: `url: ${badgePath}`, dotColor: "var(--accent-default)" };
}
