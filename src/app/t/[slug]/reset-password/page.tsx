import React, { Suspense } from "react";
import type { Metadata } from "next";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { TenantResetPasswordView } from "@/features/auth/TenantResetPasswordView";
import { SEED_SLUGS } from "@/lib/routes";

/** The reset token is in the URL: never send it on as a referrer. */
export const metadata: Metadata = { referrer: "no-referrer" };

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
