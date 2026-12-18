import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { AccountHubView } from "@/features/account/AccountHubView";
import { routes } from "@/lib/routes";

export function generateStaticParams() {
  return [{ view: "hub" }, { view: "tenants" }];
}

async function AccountViewContent({ params }: { params: Promise<{ view: string }> }) {
  const { view } = await params;
  if (view !== "hub") {
    redirect(routes.account("hub"));
  }
  return <AccountHubView />;
}

export default function AccountPage({ params }: { params: Promise<{ view: string }> }) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <AccountViewContent params={params} />
    </Suspense>
  );
}
