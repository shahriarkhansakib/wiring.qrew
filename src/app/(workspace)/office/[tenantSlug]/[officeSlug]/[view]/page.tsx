import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { OfficeRouteView } from "@/features/office/OfficeRouteView";
import { SEED_OFFICE_ROUTES, WORKSPACE_BLANK_TITLES } from "@/lib/routes";

export function generateStaticParams() {
  return SEED_OFFICE_ROUTES.flatMap(({ tenantSlug, officeSlug }) =>
    Object.keys(WORKSPACE_BLANK_TITLES.office).map((view) => ({ tenantSlug, officeSlug, view }))
  );
}

async function OfficeViewContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; view: string }>;
}) {
  const { tenantSlug, officeSlug, view } = await params;
  return <OfficeRouteView tenantSlug={tenantSlug} officeSlug={officeSlug} view={view} />;
}

export default function OfficeViewPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <OfficeViewContent params={params} />
    </Suspense>
  );
}
