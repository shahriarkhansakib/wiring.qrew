"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { BlankTitledPage } from "@/components/ui/Badges";
import { getWorkspacePageTitle } from "@/lib/routes";
import { OfficeAdminOverviewView } from "./OfficeAdminOverviewView";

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

  return <BlankTitledPage title={getWorkspacePageTitle("office-admin", view) || "Overview"} />;
}
