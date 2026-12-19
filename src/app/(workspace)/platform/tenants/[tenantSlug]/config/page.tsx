import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { PlatformTenantConfigView } from "@/features/platform/PlatformTenantConfigView";
import { SEED_SLUGS } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).map((tenantSlug) => ({ tenantSlug }));
}

async function PlatformTenantConfigContent({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  return <PlatformTenantConfigView tenantSlug={tenantSlug} />;
}

export default function PlatformTenantConfigPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <PlatformTenantConfigContent params={params} />
    </Suspense>
  );
}
