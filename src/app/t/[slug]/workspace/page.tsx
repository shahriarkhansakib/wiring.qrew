import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { TenantWorkspaceView } from "@/features/auth/TenantWorkspaceView";
import { SEED_SLUGS } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).map((slug) => ({ slug }));
}

async function TenantWorkspaceContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <TenantWorkspaceView tenantSlug={decodeURIComponent(slug)} />;
}

export default function TenantWorkspacePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <TenantWorkspaceContent params={params} />
    </Suspense>
  );
}
