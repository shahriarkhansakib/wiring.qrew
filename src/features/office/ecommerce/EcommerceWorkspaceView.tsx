"use client";

import React from "react";
import { useOfficeConfig } from "@/api";
import { BlankTitledPage } from "@/components/ui";
import { EcommerceCustomersView } from "./EcommerceCustomersView";
import { EcommerceDashboardView } from "./EcommerceDashboardView";
import { EcommerceInventoryView } from "./EcommerceInventoryView";
import { EcommerceOrdersView } from "./EcommerceOrdersView";
import { EcommerceProductsView } from "./EcommerceProductsView";
import { EcommerceSuppliersView } from "./EcommerceSuppliersView";

export function EcommerceWorkspaceView({
  officeId,
  view,
}: {
  officeId: string;
  view: string;
}) {
  const configQuery = useOfficeConfig(officeId);
  const isStandard = configQuery.data?.mode === "standard";

  switch (view) {
    case "dashboard":
    case "overview":
      if (isStandard) return <BlankTitledPage title="Dashboard" />;
      return <EcommerceDashboardView key={officeId} officeId={officeId} />;
    case "products":
      return <EcommerceProductsView key={officeId} officeId={officeId} />;
    case "inventory":
      return <EcommerceInventoryView key={officeId} officeId={officeId} />;
    case "orders":
      return <EcommerceOrdersView key={officeId} officeId={officeId} />;
    case "customers":
      return <EcommerceCustomersView key={officeId} officeId={officeId} />;
    case "suppliers":
      return <EcommerceSuppliersView key={officeId} officeId={officeId} />;
    default:
      return <BlankTitledPage title="Dashboard" />;
  }
}
