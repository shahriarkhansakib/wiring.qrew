import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { BlankTitledPage } from "@/components/ui/Badges";
import { getWorkspacePageTitle, SEED_SLUGS, WORKSPACE_BLANK_TITLES } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).flatMap((tenantSlug) =>
    Object.keys(WORKSPACE_BLANK_TITLES["tenant-super-admin"]).map((view) => ({
      tenantSlug,
      view,
    }))
  );
}

async function TenantSuperAdminContent({
  params,
}: {
  params: Promise<{ tenantSlug: string; view: string }>;
}) {
  const { view } = await params;
  return (
    <BlankTitledPage
      title={getWorkspacePageTitle("tenant-super-admin", view) || "Overview"}
    />
  );
}

export default function TenantSuperAdminViewPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <TenantSuperAdminContent params={params} />
    </Suspense>
  );
}
