import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { BlankTitledPage } from "@/components/ui/Badges";
import { PlansEntitlementsView } from "@/features/platform/PlansEntitlementsView";
import { PlatformArchiveView } from "@/features/platform/PlatformArchiveView";
import { PlatformBuildCoverageView } from "@/features/platform/PlatformBuildCoverageView";
import { PlatformOverviewView } from "@/features/platform/PlatformOverviewView";
import { PlatformTenantsView } from "@/features/platform/PlatformTenantsView";
import { getWorkspacePageTitle, WORKSPACE_BLANK_TITLES } from "@/lib/routes";

export function generateStaticParams() {
  return [
    ...Object.keys(WORKSPACE_BLANK_TITLES.platform),
    "tenants",
    "archive",
    "plans-entitlements",
    "coverage",
  ].map((view) => ({
    view,
  }));
}

async function PlatformViewContent({ params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;

  if (view === "overview") {
    return <PlatformOverviewView />;
  }
  if (view === "tenants") {
    return <PlatformTenantsView />;
  }
  if (view === "archive") {
    return <PlatformArchiveView />;
  }
  if (view === "plans-entitlements") {
    return <PlansEntitlementsView />;
  }
  if (view === "coverage") {
    return <PlatformBuildCoverageView />;
  }

  const title = getWorkspacePageTitle("platform", view) || "Platform Dashboard";
  return <BlankTitledPage title={title} />;
}

export default function PlatformViewPage({
  params,
}: {
  params: Promise<{ view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <PlatformViewContent params={params} />
    </Suspense>
  );
}
