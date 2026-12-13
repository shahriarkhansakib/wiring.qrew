import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { TenantForgotPasswordView } from "@/features/auth/TenantForgotPasswordView";
import { SEED_SLUGS } from "@/lib/routes";

export function generateStaticParams() {
  return Object.values(SEED_SLUGS.tenant).map((slug) => ({ slug }));
}

async function TenantForgotPasswordContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <TenantForgotPasswordView tenantSlug={decodeURIComponent(slug)} />;
}

export default function TenantForgotPasswordPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <TenantForgotPasswordContent params={params} />
    </Suspense>
  );
}
