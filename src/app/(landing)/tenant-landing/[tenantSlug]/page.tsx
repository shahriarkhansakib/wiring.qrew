import React, { Suspense } from "react";
import { TenantLandingRouteView } from "@/features/landing/TenantLandingRouteView";
import { SEED_SLUGS } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).map((tenantSlug) => ({ tenantSlug }));
}

async function TenantLandingContent({ params }: { params: Promise<{ tenantSlug: string }> }) {
  const { tenantSlug } = await params;
  return <TenantLandingRouteView tenantSlug={tenantSlug} />;
}

export default function TenantLandingPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  return (
    <Suspense fallback={<div className="landing-page" />}>
      <TenantLandingContent params={params} />
    </Suspense>
  );
}
