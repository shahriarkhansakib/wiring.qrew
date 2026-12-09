import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { MemberView } from "@/features/member/MemberView";
import { SEED_IDS } from "@/lib/seed-ids";

const STATIC_MEMBER_IDS = [
  SEED_IDS.user.nusrat,
  SEED_IDS.user.sakib,
  SEED_IDS.user.rafiq,
  SEED_IDS.user.jack,
  SEED_IDS.user.tanvir,
];

export function generateStaticParams() {
  return STATIC_MEMBER_IDS.map((userId) => ({ userId, view: "overview" }));
}

async function MemberViewContent({
  params,
}: {
  params: Promise<{ userId: string; view: string }>;
}) {
  const { userId } = await params;
  return <MemberView userId={userId} />;
}

export default function MemberViewPage({
  params,
}: {
  params: Promise<{ userId: string; view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <MemberViewContent params={params} />
    </Suspense>
  );
}
