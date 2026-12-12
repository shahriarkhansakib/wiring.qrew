import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { ApiContractsView } from "@/features/docs/ApiContractsView";
import { loadOpenApiSpec } from "@/lib/docs-assets";

function ApiContractsContent() {
  const result = loadOpenApiSpec();
  return <ApiContractsView result={result} />;
}

export default function DocsApiContractsPage() {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <ApiContractsContent />
    </Suspense>
  );
}
