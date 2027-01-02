"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { EcommerceWorkspaceView } from "./ecommerce/EcommerceWorkspaceView";
import { OfficeFilesView } from "./files/OfficeFilesView";
import { OfficeExpensesView } from "./financials/OfficeExpensesView";
import { OfficeFinancialsView } from "./financials/OfficeFinancialsView";
import { OfficeWalletsView } from "./financials/OfficeWalletsView";
import { OfficeFinancesView } from "./finances/OfficeFinancesView";
import { OfficeStaffsView } from "./records/OfficeStaffsView";
import { OfficeRequisitionsView } from "./requisitions/OfficeRequisitionsView";

/** Route boundary of /office: slugs in, ids down. The shell shows "not found". */
export function OfficeRouteView({
  tenantSlug,
  officeSlug,
  view,
}: {
  tenantSlug: string;
  officeSlug: string;
  view: string;
}) {
  const resolution = useRouteResolution({ tenantSlug, officeSlug });
  if (!resolution?.found) return null;
  const { tenantId, officeId } = resolution.ids;

  switch (view) {
    case "files":
      return (
        <OfficeFilesView
          tenantId={tenantId!}
          officeId={officeId!}
          tenantSlug={tenantSlug}
          officeSlug={officeSlug}
        />
      );
    case "requisitions":
      return <OfficeRequisitionsView key={officeId} tenantId={tenantId!} officeId={officeId!} />;
    case "expenses":
      return <OfficeExpensesView key={officeId} tenantId={tenantId!} officeId={officeId!} />;
    case "wallets":
      return <OfficeWalletsView key={officeId} tenantId={tenantId!} officeId={officeId!} />;
    case "financials":
      return <OfficeFinancialsView tenantId={tenantId!} officeId={officeId!} />;
    case "finances":
      return <OfficeFinancesView key={officeId} tenantId={tenantId!} officeId={officeId!} />;
    case "staff":
    case "staffs":
      return <OfficeStaffsView officeId={officeId!} tenantId={tenantId} />;
    default:
      return (
        <EcommerceWorkspaceView
          tenantId={tenantId!}
          officeId={officeId!}
          tenantSlug={tenantSlug}
          officeSlug={officeSlug}
          view={view}
        />
      );
  }
}
