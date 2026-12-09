"use client";

import React from "react";
import { RouteNotFound } from "@/components/shell/RouteNotFound";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { TenantLandingView } from "./TenantLandingView";

/** Route boundary of /tenant-landing: slug in, id down. */
export function TenantLandingRouteView({ tenantSlug }: { tenantSlug: string }) {
  const resolution = useRouteResolution({ tenantSlug });
  if (!resolution) return <div className="landing-page" aria-busy="true" />;
  if (!resolution.found) return <RouteNotFound missing={resolution.missing} />;
  return <TenantLandingView tenantId={resolution.ids.tenantId!} />;
}
