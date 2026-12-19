import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { PlatformOfficeConfigView } from "@/features/platform/PlatformOfficeConfigView";
import { SEED_OFFICE_ROUTES } from "@/lib/routes";

export function generateStaticParams() {
  return SEED_OFFICE_ROUTES.map(({ tenantSlug, officeSlug }) => ({
    tenantSlug,
    officeSlug,
  }));
}

async function PlatformOfficeConfigContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string }>;
}) {
  const { tenantSlug, officeSlug } = await params;
  return <PlatformOfficeConfigView tenantSlug={tenantSlug} officeSlug={officeSlug} />;
}

export default function PlatformOfficeConfigPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <PlatformOfficeConfigContent params={params} />
    </Suspense>
  );
}
