"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { OfficeWorkspaceView } from "./OfficeEcommerceViews";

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
  return <OfficeWorkspaceView tenantId={tenantId!} officeId={officeId!} view={view} />;
}
