import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { InvoiceRouteView } from "@/features/office-invoices/InvoiceRouteView";
import { SEED_OFFICE_ROUTES } from "@/lib/routes";

export function generateStaticParams() {
  return SEED_OFFICE_ROUTES.slice(0, 1).map(({ tenantSlug, officeSlug }) => ({
    tenantSlug,
    officeSlug,
    invoiceId: "0195b000-0000-7000-8000-000000000001",
  }));
}

type Params = Promise<{ tenantSlug: string; officeSlug: string; invoiceId: string }>;

async function OfficeInvoiceDetailContent({ params }: { params: Params }) {
  const { tenantSlug, officeSlug, invoiceId } = await params;
  return <InvoiceRouteView tenantSlug={tenantSlug} officeSlug={officeSlug} invoiceId={invoiceId} />;
}

export default function OfficeInvoiceDetailPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <OfficeInvoiceDetailContent params={params} />
    </Suspense>
  );
}
