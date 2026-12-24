"use client";

import { useCommerceOfficeSettings, usePlatformOfficeCurrency, useSetupScope } from "@/api";

/** The office's currency, on its own page and on the platform's; `null` while it is unknown. */
export function useTemplateOfficeCurrency(tenantId: string, officeId: string): string | null {
  const platform = useSetupScope() === "platform";
  const own = useCommerceOfficeSettings(platform ? "" : tenantId, officeId);
  const fromPlatform = usePlatformOfficeCurrency(tenantId, officeId, { enabled: platform });
  return (platform ? fromPlatform : own).data?.currency ?? null;
}
