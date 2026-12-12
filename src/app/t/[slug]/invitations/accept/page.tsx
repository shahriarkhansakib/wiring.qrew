import { InvitationAcceptView } from "@/features/auth/InvitationAcceptView";

export default async function TenantInvitationAcceptPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <InvitationAcceptView tenantSlug={decodeURIComponent(slug)} />;
}
