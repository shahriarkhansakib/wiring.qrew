import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { BlankTitledPage } from "@/components/ui/Badges";
import { InvoiceTemplatesView } from "@/features/office-config/InvoiceTemplatesView";
import { OfficeConfigOverviewView } from "@/features/office-config/OfficeConfigOverviewView";
import { OfficeRolesPermissionsView } from "@/features/office-config/OfficeRolesPermissionsView";
import { OfficeSectionConfigView } from "@/features/office-config/OfficeSectionConfigView";
import { QrewFlowView } from "@/features/qrewflow/QrewFlowView";
import { OFFICE_CONFIG_VIEW_TO_PAGE_ID } from "@/lib/office-sections-config";
import { getWorkspacePageTitle, WORKSPACE_BLANK_TITLES } from "@/lib/routes";

const STATIC_OFFICE_PARAMS = [
  { tenantId: "ten_sst", officeId: "off_ctg_port" },
  { tenantId: "ten_sst", officeId: "off_mgl_port" },
  { tenantId: "ten_apex", officeId: "off_dhk_corp" },
  { tenantId: "ten_apex", officeId: "off_syl_depot" },
];

export function generateStaticParams() {
  const views = [
    ...Object.keys(WORKSPACE_BLANK_TITLES["office-config"]),
    "invoice-templates",
    "workflows",
    "qrewflow",
  ];
  return STATIC_OFFICE_PARAMS.flatMap(({ tenantId, officeId }) =>
    views.map((view) => ({ tenantId, officeId, view }))
  );
}

async function OfficeConfigViewContent({
  params,
}: {
  params: Promise<{ tenantId: string; officeId: string; view: string }>;
}) {
  const { tenantId, officeId, view } = await params;

  if (view === "overview") {
    return <OfficeConfigOverviewView key={officeId} tenantId={tenantId} officeId={officeId} />;
  }
  if (view === "workflows" || view === "qrewflow") {
    return <QrewFlowView />;
  }
  if (view === "invoice-templates") {
    return <InvoiceTemplatesView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }
  if (view === "roles-permissions" || view === "roles") {
    return <OfficeRolesPermissionsView key={officeId} officeId={officeId} tenantId={tenantId} />;
  }

  const mappedPageId = OFFICE_CONFIG_VIEW_TO_PAGE_ID[view];
  if (mappedPageId) {
    return (
      <OfficeSectionConfigView
        key={`${officeId}_${mappedPageId}`}
        tenantId={tenantId}
        officeId={officeId}
        pageId={mappedPageId}
      />
    );
  }

  return <BlankTitledPage title={getWorkspacePageTitle("office-config", view) || "Overview"} />;
}

export default function OfficeConfigViewPage({
  params,
}: {
  params: Promise<{ tenantId: string; officeId: string; view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <OfficeConfigViewContent params={params} />
    </Suspense>
  );
}
