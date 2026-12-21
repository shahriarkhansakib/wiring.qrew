import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { BlankTitledPage } from "@/components/ui/Badges";
import { UiComponentsInvoicePaperView } from "@/features/ui-components/UiComponentsInvoicePaperView";
import { UiComponentsOverviewView } from "@/features/ui-components/UiComponentsOverviewView";
import { UiComponentsTableView } from "@/features/ui-components/UiComponentsTableView";

export function generateStaticParams() {
  return [{ view: "design-system" }, { view: "table" }, { view: "invoice-paper" }];
}

async function DocsUiComponentsViewContent({
  params,
}: {
  params: Promise<{ view: string }>;
}) {
  const { view } = await params;

  if (view === "invoice-paper") {
    return <UiComponentsInvoicePaperView />;
  }
  if (view === "table") {
    return <UiComponentsTableView />;
  }
  if (view === "design-system" || view === "overview") {
    return <UiComponentsOverviewView />;
  }

  return <BlankTitledPage title={view} />;
}

export default function DocsUiComponentsViewPage({
  params,
}: {
  params: Promise<{ view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <DocsUiComponentsViewContent params={params} />
    </Suspense>
  );
}
