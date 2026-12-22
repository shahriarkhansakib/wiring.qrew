import type { ClientHost } from "@/lib/client-host";
import { routes } from "@/lib/routes";
import type { SidebarConfig } from "@/lib/workspace-config";

/** Pages a client address does not serve: the landing page, account hub, platform and docs. */
const QREW_ONLY_PATH_RE = /^\/(?:$|account|platform|super-admin|sign-in|sign-up|docs|tenant-landing|profile)(?:\/|$|\?)/;

/**
 * The shell's brand and links for the address it is open on. Qrew's own addresses are unchanged.
 * A client address carries the client's brand; until the lookup answers, no brand at all.
 */
export function applyClientBrand(config: SidebarConfig, host: ClientHost): SidebarConfig {
  if (host.kind === "qrew") return config;

  const brand = host.kind === "client" ? host.brand : null;
  const home = host.kind === "client" ? routes.tenantWorkspace(host.tenantSlug) : null;
  const name = brand?.displayName ?? "";
  const served = (href: string) => !QREW_ONLY_PATH_RE.test(href);

  return {
    ...config,
    brandName: name,
    brandTitle: name,
    logoImg: brand?.logoUrl ?? brand?.iconUrl ?? null,
    logoText: name.charAt(0).toUpperCase(),
    logoBg: "var(--accent-default)",
    brandHref: home ?? config.backHref,
    backHref: served(config.backHref) ? config.backHref : (home ?? "/"),
    identityCard: null,
    items: config.items
      .filter((item) => !item.href || served(item.href))
      .map((item) => (item.label === "Qrew Profile" ? { ...item, label: "My Profile" } : item)),
    footerAction:
      config.footerAction && served(config.footerAction.href) ? config.footerAction : null,
  };
}
