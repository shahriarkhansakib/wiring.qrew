import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { DatabaseSchemaView } from "@/features/docs/DatabaseSchemaView";
import { loadDatabaseSchemaAssets } from "@/lib/docs-assets";

function DatabaseSchemaContent() {
  const assets = loadDatabaseSchemaAssets();
  return <DatabaseSchemaView assets={assets} />;
}

export default function DocsDatabaseSchemaPage() {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <DatabaseSchemaContent />
    </Suspense>
  );
}
