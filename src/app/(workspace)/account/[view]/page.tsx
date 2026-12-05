import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { AccountHubView } from "@/features/account/AccountHubView";

export function generateStaticParams() {
  return [{ view: "hub" }, { view: "tenants" }];
}

async function AccountViewContent({ params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;
  return <AccountHubView view={view} />;
}

export default function AccountPage({ params }: { params: Promise<{ view: string }> }) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <AccountViewContent params={params} />
    </Suspense>
  );
}
