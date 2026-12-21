"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { OfficeFileDetailView } from "./OfficeFileDetailView";

export function OfficeFileDetailRouteView({
  tenantSlug,
  officeSlug,
  fileId,
}: {
  tenantSlug: string;
  officeSlug: string;
  fileId: string;
}) {
  const resolution = useRouteResolution({ tenantSlug, officeSlug });
  if (!resolution?.found) return null;
  const { tenantId, officeId } = resolution.ids;

  return (
    <OfficeFileDetailView
      tenantId={tenantId!}
      officeId={officeId!}
      tenantSlug={tenantSlug}
      officeSlug={officeSlug}
      fileId={fileId}
    />
  );
}
