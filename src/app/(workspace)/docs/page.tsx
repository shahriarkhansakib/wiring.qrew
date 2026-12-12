import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { UiComponentsOverviewView } from "@/features/ui-components/UiComponentsOverviewView";

export default function DocsRootPage() {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <UiComponentsOverviewView />
    </Suspense>
  );
}
