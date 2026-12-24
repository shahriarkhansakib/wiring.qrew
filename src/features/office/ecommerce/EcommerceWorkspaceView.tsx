"use client";

import React from "react";
import { useOfficeConfig } from "@/api";
import { BlankTitledPage } from "@/components/ui";
import { OfficeClientsView } from "../records/OfficeClientsView";
import { EcommercePageSkeleton } from "./ecommerce-ui";
import { EcommerceCustomersView } from "./EcommerceCustomersView";
import { EcommerceDashboardView } from "./EcommerceDashboardView";
import { EcommerceInventoryView } from "./EcommerceInventoryView";
import { EcommerceOrdersView } from "./EcommerceOrdersView";
import { EcommerceProductsView } from "./EcommerceProductsView";
import { EcommerceSuppliersView } from "./EcommerceSuppliersView";

export function EcommerceWorkspaceView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  view,
}: {
  tenantId: string;
  officeId: string;
  tenantSlug: string;
  officeSlug: string;
  view: string;
}) {
  const configQuery = useOfficeConfig(officeId);
  const isStandard = configQuery.data?.mode === "standard";

  switch (view) {
    case "dashboard":
    case "overview":
      if (isStandard) return <BlankTitledPage title="Dashboard" />;
      return (
        <EcommerceDashboardView
          key={officeId}
          tenantId={tenantId}
          officeId={officeId}
          tenantSlug={tenantSlug}
          officeSlug={officeSlug}
        />
      );
    case "clients":
      if (configQuery.isPending) return <EcommercePageSkeleton />;
      if (isStandard) return <OfficeClientsView officeId={officeId} />;
      return <EcommerceCustomersView key={officeId} tenantId={tenantId} officeId={officeId} />;
    case "products":
      return (
        <EcommerceProductsView
          key={officeId}
          tenantId={tenantId}
          officeId={officeId}
          tenantSlug={tenantSlug}
          officeSlug={officeSlug}
        />
      );
    case "inventory":
      return <EcommerceInventoryView key={officeId} tenantId={tenantId} officeId={officeId} />;
    case "orders":
      return <EcommerceOrdersView key={officeId} tenantId={tenantId} officeId={officeId} />;
    case "customers":
      return <EcommerceCustomersView key={officeId} tenantId={tenantId} officeId={officeId} />;
    case "suppliers":
      return <EcommerceSuppliersView key={officeId} officeId={officeId} />;
    default:
      return <BlankTitledPage title="Dashboard" />;
  }
}
