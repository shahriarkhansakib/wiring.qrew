import { TenantSignInView } from "@/features/auth/TenantSignInView";

export default async function TenantSignInPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <TenantSignInView tenantSlug={decodeURIComponent(slug)} />;
}
