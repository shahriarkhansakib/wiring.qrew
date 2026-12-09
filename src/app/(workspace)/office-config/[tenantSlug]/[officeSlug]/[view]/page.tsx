import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { OfficeConfigRouteView } from "@/features/office-config/OfficeConfigRouteView";
import { SEED_OFFICE_ROUTES, WORKSPACE_BLANK_TITLES } from "@/lib/routes";

export function generateStaticParams() {
  const views = [
    ...Object.keys(WORKSPACE_BLANK_TITLES["office-config"]),
    "invoice-templates",
    "workflows",
    "qrewflow",
  ];
  return SEED_OFFICE_ROUTES.flatMap(({ tenantSlug, officeSlug }) =>
    views.map((view) => ({ tenantSlug, officeSlug, view }))
  );
}

async function OfficeConfigViewContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; view: string }>;
}) {
  const { tenantSlug, officeSlug, view } = await params;
  return <OfficeConfigRouteView tenantSlug={tenantSlug} officeSlug={officeSlug} view={view} />;
}

export default function OfficeConfigViewPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <OfficeConfigViewContent params={params} />
    </Suspense>
  );
}
