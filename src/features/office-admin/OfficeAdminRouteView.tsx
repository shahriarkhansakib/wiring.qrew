"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { BlankTitledPage } from "@/components/ui/Badges";
import { getWorkspacePageTitle } from "@/lib/routes";
import { OfficeAdminOverviewView } from "./OfficeAdminOverviewView";
import { OfficeDeliverySettingsView } from "./OfficeDeliverySettingsView";
import { OfficePaymentSettingsView } from "./OfficePaymentSettingsView";
import { OfficeRolesPermissionsView } from "./OfficeRolesPermissionsView";

/** Route boundary of /office-admin: slugs in, ids down. The shell shows "not found". */
export function OfficeAdminRouteView({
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
  const tenantId = resolution.ids.tenantId!;
  const officeId = resolution.ids.officeId!;

  if (view === "overview") {
    return (
      <OfficeAdminOverviewView
        key={officeId}
        tenantId={tenantId}
        officeId={officeId}
        tenantSlug={tenantSlug}
        officeSlug={officeSlug}
      />
    );
  }
  if (view === "roles-permissions" || view === "roles") {
    return <OfficeRolesPermissionsView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }
  if (view === "delivery-settings" || view === "delivery") {
    return <OfficeDeliverySettingsView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }
  if (view === "payment-settings" || view === "payment") {
    return <OfficePaymentSettingsView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }

  return <BlankTitledPage title={getWorkspacePageTitle("office-admin", view) || "Overview"} />;
}
