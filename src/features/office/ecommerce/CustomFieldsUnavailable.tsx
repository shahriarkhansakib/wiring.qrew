"use client";

import React from "react";
import { Alert, Button } from "@/components/ui";

/** Shown in place of custom-field columns and inputs when their definitions cannot be read. */
export function CustomFieldsUnavailable({ onRetry }: { readonly onRetry?: () => void }) {
  return (
    <Alert
      variant="warning"
      title="Custom fields unavailable"
      description="Custom fields are hidden. Saved values are not changed."
      action={
        onRetry ? (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        ) : undefined
      }
    />
  );
}
