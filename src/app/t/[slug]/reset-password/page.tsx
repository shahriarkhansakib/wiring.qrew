import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { TenantResetPasswordView } from "@/features/auth/TenantResetPasswordView";
import { SEED_SLUGS } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).map((slug) => ({ slug }));
}

async function TenantResetPasswordContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <TenantResetPasswordView tenantSlug={decodeURIComponent(slug)} />;
}

export default function TenantResetPasswordPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <TenantResetPasswordContent params={params} />
    </Suspense>
  );
}
