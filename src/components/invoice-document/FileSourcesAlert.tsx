"use client";

import React from "react";
import { Alert, Button } from "@/components/ui";

interface FileSourcesAlertProps {
  readonly loading: boolean;
  readonly error: Error | null;
  readonly onRetry: () => void;
}

/** Says why file fields or expense tokens are not offered yet. */
export function FileSourcesAlert({ loading, error, onRetry }: FileSourcesAlertProps) {
  if (error) {
    return (
      <Alert
        variant="warning"
        title="Could not load file fields and expense categories"
        description={error.message}
        action={
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        }
      />
    );
  }
  return loading ? <Alert variant="info" title="Loading file fields and expense categories…" /> : null;
}
