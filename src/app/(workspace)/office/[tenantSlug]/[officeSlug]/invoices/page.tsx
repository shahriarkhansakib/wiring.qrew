import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { InvoicesRouteView } from "@/features/office-invoices/InvoicesRouteView";
import { SEED_OFFICE_ROUTES } from "@/lib/routes";

export function generateStaticParams() {
  return SEED_OFFICE_ROUTES.map(({ tenantSlug, officeSlug }) => ({ tenantSlug, officeSlug }));
}

type Params = Promise<{ tenantSlug: string; officeSlug: string }>;

async function OfficeInvoicesContent({ params }: { params: Params }) {
  const { tenantSlug, officeSlug } = await params;
  return <InvoicesRouteView tenantSlug={tenantSlug} officeSlug={officeSlug} />;
}

export default function OfficeInvoicesPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <OfficeInvoicesContent params={params} />
    </Suspense>
  );
}
