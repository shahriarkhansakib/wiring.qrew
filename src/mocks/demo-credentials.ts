import type { DemoAuthPresetDto } from "@/contracts";
import { DEFAULT_CONTEXT_SLUGS, routes, SEED_SLUGS } from "@/lib/routes";
import type { PlatformRole } from "@/lib/types";

export interface MockDemoAuthAccount extends DemoAuthPresetDto {
  name: string;
  platformRole: PlatformRole;
}

/**
 * Fictional demo accounts for `GET /api/v1/auth/demo-presets` and mock credential
 * verification (`POST /api/v1/auth/sign-in`). Lives strictly in mock backend seed data.
 */
export const MOCK_DEMO_AUTH_ACCOUNTS: readonly MockDemoAuthAccount[] = [
  {
    id: "qrew-account",
    label: "Qrew Account",
    title: "Qrew Account Hub (Main Platform)",
    indicatorClass: "qrew-account",
    icon: "qrewAccount",
    name: "Rafiqul Islam",
    email: "rafiqul.islam@meridian.com",
    password: "QrewAccount#2026",
    roleLabel: "Qrew Account Holder",
    platformRole: "Platform User",
    redirectPath: routes.account("hub"),
  },
  {
    id: "platform",
    label: "Platform Admin",
    title: "Platform Admin",
    indicatorClass: "platform",
    name: "Sakib",
    email: "sakib@qrew.io",
    password: "PlatformAdmin#2026",
    roleLabel: "Platform Owner",
    platformRole: "Platform Owner",
    redirectPath: routes.platform("overview"),
  },
  {
    id: "tenant",
    label: "Tenant",
    title: "Tenant Admin Panel",
    indicatorClass: "tenant",
    name: "Rafiqul Islam",
    email: "rafiq@qrew.io",
    password: "TenantAdmin#2026",
    roleLabel: "Tenant Admin (SST)",
    platformRole: "Platform User",
    redirectPath: routes.tenant(DEFAULT_CONTEXT_SLUGS.tenant, "overview"),
  },
  {
    id: "office",
    label: "Office/E-commerce",
    title: "Office / E-commerce",
    indicatorClass: "office",
    name: "Jack Rahman",
    email: "jack@qrew.io",
    password: "OfficeLead#2026",
    roleLabel: "Office Manager",
    platformRole: "Platform User",
    redirectPath: routes.office(
      DEFAULT_CONTEXT_SLUGS.tenant,
      SEED_SLUGS.office.chittagong,
      "overview",
    ),
  },
  {
    id: "office-config",
    label: "Office Config",
    title: "Office Configuration Centre",
    indicatorClass: "config",
    name: "Mina Chowdhury",
    email: "mina@qrew.io",
    password: "OfficeConfig#2026",
    roleLabel: "Platform Admin / Config",
    platformRole: "Platform Admin",
    redirectPath: routes.officeConfig(
      DEFAULT_CONTEXT_SLUGS.tenant,
      DEFAULT_CONTEXT_SLUGS.office,
      "overview",
    ),
  },
  {
    id: "ui-components",
    label: "UI Component",
    title: "UI Component",
    indicatorClass: "ui-components",
    name: "Sakib",
    email: "ui.demo@qrew.io",
    password: "UiShowcase#2026",
    roleLabel: "UI Components",
    platformRole: "Platform User",
    redirectPath: routes.uiComponents("design-system"),
  },
];

export function toDemoAuthPresetDto(account: MockDemoAuthAccount): DemoAuthPresetDto {
  return {
    id: account.id,
    label: account.label,
    title: account.title,
    indicatorClass: account.indicatorClass,
    ...(account.icon ? { icon: account.icon } : {}),
    email: account.email,
    password: account.password,
    roleLabel: account.roleLabel,
    redirectPath: account.redirectPath,
  };
}
