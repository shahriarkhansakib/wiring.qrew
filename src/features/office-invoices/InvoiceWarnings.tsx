import React from "react";
import { Alert } from "@/components/ui";

/** Shown wherever an invoice is edited or issued; never blocks. */
export function InvoiceWarnings({ warnings }: { readonly warnings: readonly string[] }) {
  if (warnings.length === 0) return null;
  return (
    <Alert
      variant="warning"
      title={warnings.length === 1 ? "Check this before you issue" : "Check these before you issue"}
      description={warnings.join(" ")}
    />
  );
}
