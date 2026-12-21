"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { InvoiceDetailView } from "./InvoiceDetailView";

interface InvoiceRouteViewProps {
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly invoiceId: string;
}

/** Route boundary: slugs in, ids down. The shell shows "not found". */
export function InvoiceRouteView({ tenantSlug, officeSlug, invoiceId }: InvoiceRouteViewProps) {
  const resolution = useRouteResolution({ tenantSlug, officeSlug });
  if (!resolution?.found) return null;
  const { tenantId, officeId } = resolution.ids;

  return (
    <InvoiceDetailView
      key={officeId}
      tenantId={tenantId!}
      officeId={officeId!}
      tenantSlug={tenantSlug}
      officeSlug={officeSlug}
      invoiceId={invoiceId}
      />
  );
}
