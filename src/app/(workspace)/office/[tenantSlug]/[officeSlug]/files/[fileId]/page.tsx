import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { OfficeFileDetailRouteView } from "@/features/office/files/OfficeFileDetailRouteView";
import { SEED_OFFICE_ROUTES } from "@/lib/routes";

export function generateStaticParams() {
  return SEED_OFFICE_ROUTES.slice(0, 1).map(({ tenantSlug, officeSlug }) => ({
    tenantSlug,
    officeSlug,
    fileId: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a00",
  }));
}

async function OfficeFileDetailContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; fileId: string }>;
}) {
  const { tenantSlug, officeSlug, fileId } = await params;
  return (
    <OfficeFileDetailRouteView
      tenantSlug={tenantSlug}
      officeSlug={officeSlug}
      fileId={fileId}
    />
  );
}

export default function OfficeFileDetailPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; officeSlug: string; fileId: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <OfficeFileDetailContent params={params} />
    </Suspense>
  );
}
