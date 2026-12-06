import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { TenantSlugRedirectClient } from "@/features/account/TenantSlugRedirectClient";

export function generateStaticParams() {
  return [{ slug: "meridian-group" }, { slug: "sst" }, { slug: "apex" }];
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
