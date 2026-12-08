"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { OfficeWorkspaceView } from "./OfficeEcommerceViews";
import { OfficeFilesView } from "./files/OfficeFilesView";
import { OfficeExpensesView } from "./financials/OfficeExpensesView";
import { OfficeFinancialsView } from "./financials/OfficeFinancialsView";
import { OfficeWalletsView } from "./financials/OfficeWalletsView";
import { OfficeClientsView } from "./records/OfficeClientsView";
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
      return <OfficeFilesView officeId={officeId!} />;
    case "requisitions":
      return <OfficeRequisitionsView officeId={officeId!} />;
    case "expenses":
      return <OfficeExpensesView officeId={officeId!} />;
    case "wallets":
      return <OfficeWalletsView officeId={officeId!} />;
    case "financials":
      return <OfficeFinancialsView officeId={officeId!} />;
    case "clients":
      return <OfficeClientsView officeId={officeId!} />;
    case "staffs":
      return <OfficeStaffsView officeId={officeId!} />;
    default:
      return <OfficeWorkspaceView tenantId={tenantId!} officeId={officeId!} view={view} />;
  }
}
