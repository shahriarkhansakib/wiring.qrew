"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { OfficeInvoicesView } from "./OfficeInvoicesView";

interface InvoicesRouteViewProps {
  readonly tenantSlug: string;
  readonly officeSlug: string;
}

/** Route boundary: slugs in, ids down. The shell shows "not found". */
export function InvoicesRouteView({ tenantSlug, officeSlug }: InvoicesRouteViewProps) {
  const resolution = useRouteResolution({ tenantSlug, officeSlug });
  if (!resolution?.found) return null;
  const { tenantId, officeId } = resolution.ids;

  return (
    <OfficeInvoicesView
      key={officeId}
      tenantId={tenantId!}
      officeId={officeId!}
      tenantSlug={tenantSlug}
      officeSlug={officeSlug}
      />
  );
}
