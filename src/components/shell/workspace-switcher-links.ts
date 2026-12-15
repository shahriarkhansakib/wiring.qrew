import { API_MODE, isDocsEnabled, type ApiMode } from "@/api/config";
import { DEFAULT_CONTEXT_SLUGS, routes, SEED_SLUGS } from "@/lib/routes";
import { terms } from "@/lib/terms";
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
    label: terms.Tenant,
    title: `${terms.Tenant} Admin Panel`,
    indicatorClass: "tenant",
    href: routes.tenant(DEFAULT_CONTEXT_SLUGS.tenant, "overview"),
  },
  {
    id: "office",
    label: `${terms.Office}/E-commerce`,
    title: `${terms.Office} / E-commerce`,
    indicatorClass: "office",
    href: routes.office(
      DEFAULT_CONTEXT_SLUGS.tenant,
      SEED_SLUGS.office.chittagong
    ),
    splitLinks: [
      {
        id: "office-mongla",
        label: terms.Office,
        title: `Mongla ${terms.Office}`,
        href: routes.office(DEFAULT_CONTEXT_SLUGS.tenant, SEED_SLUGS.office.mongla),
      },
      {
        id: "office-ecommerce",
        label: "E-commerce",
        title: `Chittagong ${terms.Office} (E-commerce)`,
        href: routes.office(
          DEFAULT_CONTEXT_SLUGS.tenant,
          SEED_SLUGS.office.chittagong
        ),
      },
    ],
  },
  {
    id: "office-config",
    label: `${terms.Office} Config`,
    title: `${terms.Office} Configuration Centre`,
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
