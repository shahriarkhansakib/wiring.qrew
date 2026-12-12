import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { TenantSignInView } from "@/features/auth/TenantSignInView";
import { SEED_SLUGS } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).map((slug) => ({ slug }));
}

async function TenantSignInContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <TenantSignInView tenantSlug={decodeURIComponent(slug)} />;
}

export default function TenantSignInPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <TenantSignInContent params={params} />
    </Suspense>
  );
}
