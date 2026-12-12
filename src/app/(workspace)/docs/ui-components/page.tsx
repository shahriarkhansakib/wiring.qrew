import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { UiComponentsOverviewView } from "@/features/ui-components/UiComponentsOverviewView";

export default function DocsUiComponentsRootPage() {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <UiComponentsOverviewView />
    </Suspense>
  );
}
