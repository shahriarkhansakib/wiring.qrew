"use client";

import React from "react";
import { useRouteResolution } from "@/components/shell/useRouteResolution";
import { BlankTitledPage } from "@/components/ui/Badges";
import { QrewFlowView } from "@/features/qrewflow";
import { OFFICE_CONFIG_VIEW_TO_PAGE_ID } from "@/lib/office-sections-config";
import { MODULE_KEY_BY_CONFIG_VIEW } from "@/lib/module-labels";
import { getWorkspacePageTitle } from "@/lib/routes";
import { InvoiceTemplatesView } from "./invoice-templates/InvoiceTemplatesView";
import { OfficeConfigDashboardView } from "./OfficeConfigDashboardView";
import { OfficeCustomFieldsView } from "./OfficeCustomFieldsView";
import { OfficeModuleConfigView } from "./OfficeModuleConfigView";
import { OfficeModulesView } from "./OfficeModulesView";
import { OfficeRolesPermissionsView } from "./OfficeRolesPermissionsView";
import { OfficeSectionConfigView } from "./OfficeSectionConfigView";
import { OfficeThemeView } from "./OfficeThemeView";

/** Route boundary of /office-config: slugs in, ids down. The shell shows "not found". */
export function OfficeConfigRouteView({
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
      <OfficeConfigDashboardView
        key={officeId}
        tenantId={tenantId}
        officeId={officeId}
        tenantSlug={tenantSlug}
        officeSlug={officeSlug}
      />
    );
  }
  if (view === "workflows" || view === "qrewflow") {
    return <QrewFlowView key={officeId} officeId={officeId} />;
  }
  if (view === "invoice-templates") {
    return <InvoiceTemplatesView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }
  if (view === "roles-permissions" || view === "roles") {
    return <OfficeRolesPermissionsView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }
  if (view === "fields" || view === "custom-fields") {
    return <OfficeCustomFieldsView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }
  if (view === "modules") {
    return <OfficeModulesView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }
  if (view === "theme") {
    return (
      <OfficeThemeView
        key={officeId}
        officeId={officeId}
        tenantId={tenantId}
      />
    );
  }

  const moduleKey = MODULE_KEY_BY_CONFIG_VIEW[view];
  if (moduleKey) {
    return (
      <OfficeModuleConfigView
        key={`${officeId}_${moduleKey}`}
        tenantId={tenantId}
        officeId={officeId}
        moduleKey={moduleKey}
        context="office"
      />
    );
  }

  const mappedPageId = OFFICE_CONFIG_VIEW_TO_PAGE_ID[view];
  if (mappedPageId) {
    return (
      <OfficeSectionConfigView
        key={`${officeId}_${mappedPageId}`}
        officeId={officeId}
        pageId={mappedPageId}
        tenantSlug={tenantSlug}
        officeSlug={officeSlug}
      />
    );
  }

  return <BlankTitledPage title={getWorkspacePageTitle("office-config", view) || "Overview"} />;
}
