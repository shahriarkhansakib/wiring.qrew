import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { PlatformOfficeModuleConfigView } from "@/features/platform/PlatformOfficeModuleConfigView";
import { CONFIGURABLE_FEATURE_MODULES } from "@/lib/module-labels";
import { SEED_OFFICE_ROUTES } from "@/lib/routes";

export function generateStaticParams() {
  return SEED_OFFICE_ROUTES.flatMap(({ tenantSlug, officeSlug }) =>
    CONFIGURABLE_FEATURE_MODULES.map((moduleKey) => ({
      tenantSlug,
      officeSlug,
      moduleKey,
    }))
  );
}

async function PlatformOfficeModuleConfigContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; moduleKey: string }>;
}) {
  const { tenantSlug, officeSlug, moduleKey } = await params;
  return (
    <PlatformOfficeModuleConfigView
      tenantSlug={tenantSlug}
      officeSlug={officeSlug}
      moduleKey={moduleKey}
    />
  );
}

export default function PlatformOfficeModuleConfigPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; moduleKey: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <PlatformOfficeModuleConfigContent params={params} />
    </Suspense>
  );
}
