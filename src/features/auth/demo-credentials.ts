import { DEFAULT_CONTEXT_SLUGS, routes, SEED_SLUGS } from "@/lib/routes";
import type { IconName } from "@/lib/types";
import { SEED_IDS } from "@/lib/seed-ids";

export interface WorkspaceDemoPreset {
  id: string;
  label: string;
  title: string;
  indicatorClass: string;
  icon?: IconName;
  href: string;
  splitLinks?: readonly {
    id: string;
    label: string;
    title: string;
    href: string;
  }[];
  demoAccount: {
    userId?: string;
    name: string;
    email: string;
    password: string;
    roleLabel: string;
    platformRole: string;
  };
}

export const WORKSPACE_DEMO_PRESETS: readonly WorkspaceDemoPreset[] = [
  {
    id: "qrew-account",
    label: "Qrew Account",
    title: "Qrew Account Hub (Main Platform)",
    indicatorClass: "qrew-account",
    icon: "qrewAccount",
    href: routes.account("hub"),
    demoAccount: {
      userId: SEED_IDS.user.rafiqAccount,
      name: "Rafiqul Islam",
      email: "rafiqul.islam@meridian.com",
      password: "QrewAccount#2026",
      roleLabel: "Qrew Account Holder",
      platformRole: "Platform User",
    },
  },
  {
    id: "platform",
    label: "Platform Admin",
    title: "Platform Admin",
    indicatorClass: "platform",
    href: routes.platform("overview"),
    demoAccount: {
      userId: SEED_IDS.user.sakib,
      name: "Sakib",
      email: "sakib@qrew.io",
      password: "PlatformAdmin#2026",
      roleLabel: "Platform Owner",
      platformRole: "Platform Owner",
    },
  },
  {
    id: "tenant",
    label: "Tenant",
    title: "Tenant Admin Panel",
    indicatorClass: "tenant",
    href: routes.tenant(DEFAULT_CONTEXT_SLUGS.tenant, "overview"),
    demoAccount: {
      userId: SEED_IDS.user.rafiq,
      name: "Rafiqul Islam",
      email: "rafiq@qrew.io",
      password: "TenantAdmin#2026",
      roleLabel: "Tenant Admin (SST)",
      platformRole: "Platform User",
    },
  },
  {
    id: "office",
    label: "Office/E-commerce",
    title: "Office / E-commerce",
    indicatorClass: "office",
    href: routes.office(DEFAULT_CONTEXT_SLUGS.tenant, SEED_SLUGS.office.chittagong, "overview"),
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
        href: routes.office(DEFAULT_CONTEXT_SLUGS.tenant, SEED_SLUGS.office.chittagong, "overview"),
      },
    ],
    demoAccount: {
      userId: SEED_IDS.user.jack,
      name: "Jack Rahman",
      email: "jack@qrew.io",
      password: "OfficeLead#2026",
      roleLabel: "Office Manager",
      platformRole: "Platform User",
    },
  },
  {
    id: "office-config",
    label: "Office Config",
    title: "Office Configuration Centre",
    indicatorClass: "config",
    href: routes.officeConfig(
      DEFAULT_CONTEXT_SLUGS.tenant,
      DEFAULT_CONTEXT_SLUGS.office,
      "overview"
    ),
    demoAccount: {
      userId: SEED_IDS.user.mina,
      name: "Mina Chowdhury",
      email: "mina@qrew.io",
      password: "OfficeConfig#2026",
      roleLabel: "Platform Admin / Config",
      platformRole: "Platform Admin",
    },
  },
  {
    id: "ui-components",
    label: "UI Component",
    title: "UI Component",
    indicatorClass: "ui-components",
    href: routes.uiComponents("design-system"),
    demoAccount: {
      userId: SEED_IDS.user.sakib,
      name: "Sakib",
      email: "ui.demo@qrew.io",
      password: "UiShowcase#2026",
      roleLabel: "UI Components",
      platformRole: "Platform User",
    },
  },
];
