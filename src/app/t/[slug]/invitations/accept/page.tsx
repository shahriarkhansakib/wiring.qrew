import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { InvitationAcceptView } from "@/features/auth/InvitationAcceptView";
import { SEED_SLUGS } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).map((slug) => ({ slug }));
}

async function TenantInvitationAcceptContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <InvitationAcceptView tenantSlug={decodeURIComponent(slug)} />;
}

export default function TenantInvitationAcceptPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <TenantInvitationAcceptContent params={params} />
    </Suspense>
  );
}
