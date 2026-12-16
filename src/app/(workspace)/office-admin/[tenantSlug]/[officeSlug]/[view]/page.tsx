import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { OfficeAdminRouteView } from "@/features/office-admin/OfficeAdminRouteView";
import { SEED_OFFICE_ROUTES, WORKSPACE_BLANK_TITLES } from "@/lib/routes";

export function generateStaticParams() {
  return SEED_OFFICE_ROUTES.flatMap(({ tenantSlug, officeSlug }) =>
    Object.keys(WORKSPACE_BLANK_TITLES["office-admin"]).map((view) => ({
      tenantSlug,
      officeSlug,
      view,
    }))
  );
}

async function OfficeAdminViewContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; view: string }>;
}) {
  const { tenantSlug, officeSlug, view } = await params;
  return <OfficeAdminRouteView tenantSlug={tenantSlug} officeSlug={officeSlug} view={view} />;
}

export default function OfficeAdminViewPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <OfficeAdminViewContent params={params} />
    </Suspense>
  );
}
