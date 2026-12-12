"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { TenantMembersView } from "./TenantMembersView";
import { TenantOfficesView } from "./TenantOfficesView";
import { TenantOverviewView } from "./TenantOverviewView";
import { TenantRolesView } from "./TenantRolesView";
import { TenantSettingsView } from "./TenantSettingsView";

/** Route boundary of /tenant: slug in, id down. The shell shows "not found". */
export function TenantRouteView({ tenantSlug, view }: { tenantSlug: string; view: string }) {
  const resolution = useRouteResolution({ tenantSlug });
  if (!resolution?.found) return null;
  const tenantId = resolution.ids.tenantId!;

  switch (view) {
    case "offices":
      return <TenantOfficesView tenantId={tenantId} tenantSlug={tenantSlug} />;
    case "members":
      return <TenantMembersView tenantId={tenantId} tenantSlug={tenantSlug} />;
    case "roles":
      return <TenantRolesView tenantId={tenantId} />;
    case "settings":
      return <TenantSettingsView tenantId={tenantId} />;
    case "overview":
    default:
      return <TenantOverviewView tenantId={tenantId} tenantSlug={tenantSlug} />;
  }
}

/** Route boundary for `/tenant-super-admin/[tenantSlug]/setting`. */
export function TenantSettingsRouteView({ tenantSlug }: { tenantSlug: string }) {
  const resolution = useRouteResolution({ tenantSlug });
  if (!resolution?.found) return null;
  return <TenantSettingsView tenantId={resolution.ids.tenantId!} />;
}
