import { API_MODE, isDocsEnabled, type ApiMode } from "@/api/config";
import { DEFAULT_CONTEXT_SLUGS, routes, SEED_SLUGS } from "@/lib/routes";
import type { IconName } from "@/lib/types";

export interface WorkspaceSwitcherItem {
  id: string;
  label: string;
  title: string;
  indicatorClass: string;
  icon?: IconName;
  href?: string;
  splitLinks?: readonly {
    id: string;
    label: string;
    title: string;
    href: string;
  }[];
}

const ALL_WORKSPACE_SWITCHER_LINKS: readonly WorkspaceSwitcherItem[] = [
  {
    id: "qrew-account",
    label: "Qrew Account",
    title: "Qrew Account Hub (Main Platform)",
    indicatorClass: "qrew-account",
    icon: "qrewAccount",
    href: routes.account("hub"),
  },
  {
    id: "platform",
    label: "Platform Admin",
    title: "Platform Admin",
    indicatorClass: "platform",
    href: routes.platform("overview"),
  },
  {
    id: "tenant",
    label: "Tenant",
    title: "Tenant Admin Panel",
    indicatorClass: "tenant",
    href: routes.tenant(DEFAULT_CONTEXT_SLUGS.tenant, "overview"),
  },
  {
    id: "office",
    label: "Office/E-commerce",
    title: "Office / E-commerce",
    indicatorClass: "office",
    href: routes.office(
      DEFAULT_CONTEXT_SLUGS.tenant,
      SEED_SLUGS.office.chittagong,
      "overview",
    ),
    splitLinks: [
      {
        id: "office-mongla",
        label: "Office",
        title: "Mongla Office",
        href: routes.office(DEFAULT_CONTEXT_SLUGS.tenant, SEED_SLUGS.office.mongla, "overview"),
      },
      {
        id: "office-ecommerce",
        label: "E-commerce",
        title: "Chittagong Store",
        href: routes.office(
          DEFAULT_CONTEXT_SLUGS.tenant,
          SEED_SLUGS.office.chittagong,
          "overview",
        ),
      },
    ],
  },
  {
    id: "office-config",
    label: "Office Config",
    title: "Office Configuration Centre",
    indicatorClass: "config",
    href: routes.officeConfig(
      DEFAULT_CONTEXT_SLUGS.tenant,
      DEFAULT_CONTEXT_SLUGS.office,
      "overview",
    ),
  },
  {
    id: "docs",
    label: "Docs",
    title: "Engineering Docs",
    indicatorClass: "docs",
    href: routes.docs("ui-components/design-system"),
  },
];

export function getWorkspaceSwitcherLinks(
  apiMode: ApiMode = API_MODE,
): readonly WorkspaceSwitcherItem[] {
  if (isDocsEnabled(apiMode)) {
    return ALL_WORKSPACE_SWITCHER_LINKS;
  }
  return ALL_WORKSPACE_SWITCHER_LINKS.filter((item) => item.id !== "docs");
}

/** Non-secret workspace navigation pills used by the landing shell switcher. */
export const WORKSPACE_SWITCHER_LINKS: readonly WorkspaceSwitcherItem[] =
  getWorkspaceSwitcherLinks();
