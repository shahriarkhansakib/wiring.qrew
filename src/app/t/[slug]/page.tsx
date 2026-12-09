import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { TenantSlugRedirectClient } from "@/features/account/TenantSlugRedirectClient";
import { SEED_SLUGS } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).map((slug) => ({ slug }));
}

async function TenantSlugContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <TenantSlugRedirectClient slug={slug} />;
}

export default function TenantSlugPortalPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <TenantSlugContent params={params} />
    </Suspense>
  );
}
