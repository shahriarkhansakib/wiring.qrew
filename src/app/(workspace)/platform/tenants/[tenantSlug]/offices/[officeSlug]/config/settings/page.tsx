import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { PlatformOfficeSettingsConfigView } from "@/features/platform/PlatformOfficeSettingsConfigView";
import { SEED_OFFICE_ROUTES } from "@/lib/routes";

export function generateStaticParams() {
  return SEED_OFFICE_ROUTES.map(({ tenantSlug, officeSlug }) => ({
    tenantSlug,
    officeSlug,
  }));
}

async function PlatformOfficeSettingsConfigContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string }>;
}) {
  const { tenantSlug, officeSlug } = await params;
  return <PlatformOfficeSettingsConfigView tenantSlug={tenantSlug} officeSlug={officeSlug} />;
}

export default function PlatformOfficeSettingsConfigPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <PlatformOfficeSettingsConfigContent params={params} />
    </Suspense>
  );
}
