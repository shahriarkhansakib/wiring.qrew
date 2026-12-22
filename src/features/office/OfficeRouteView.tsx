"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { EcommerceWorkspaceView } from "./ecommerce/EcommerceWorkspaceView";
import { OfficeFilesView } from "./files/OfficeFilesView";
import { OfficeExpensesView } from "./financials/OfficeExpensesView";
import { OfficeFinancialsView } from "./financials/OfficeFinancialsView";
import { OfficeWalletsView } from "./financials/OfficeWalletsView";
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
      return <OfficeFilesView officeId={officeId!} tenantId={tenantId} />;
    case "requisitions":
      return <OfficeRequisitionsView officeId={officeId!} tenantId={tenantId} />;
    case "expenses":
      return <OfficeExpensesView officeId={officeId!} tenantId={tenantId} />;
    case "wallets":
      return <OfficeWalletsView officeId={officeId!} tenantId={tenantId} />;
    case "financials":
      return <OfficeFinancialsView officeId={officeId!} tenantId={tenantId} />;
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
