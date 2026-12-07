import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { TenantRouteView } from "@/features/tenant/TenantRouteView";
import { SEED_SLUGS } from "@/lib/routes";

const TENANT_VIEWS = ["overview", "offices", "members", "roles", "settings"];

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).flatMap((tenantSlug) =>
    TENANT_VIEWS.map((view) => ({ tenantSlug, view }))
  );
}

async function TenantViewContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; view: string }>;
}) {
  const { tenantSlug, view } = await params;
  return <TenantRouteView tenantSlug={tenantSlug} view={view} />;
}

export default function TenantViewPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <TenantViewContent params={params} />
    </Suspense>
  );
}
