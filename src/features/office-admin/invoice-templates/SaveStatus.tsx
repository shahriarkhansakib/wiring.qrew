import React from "react";
import type { AutosaveStatus } from "@/components/invoice-document";
import { Badge, type BadgeVariant } from "@/components/ui";

const STATES: Record<AutosaveStatus, { label: string; variant: BadgeVariant } | null> = {
  idle: null,
  pending: { label: "Unsaved changes", variant: "neutral" },
  saving: { label: "Saving…", variant: "info" },
  saved: { label: "Saved", variant: "success" },
  failed: { label: "Save failed", variant: "danger" },
  conflict: { label: "Not saved: conflict", variant: "warning" },
};

export function SaveStatus({ status }: { status: AutosaveStatus }) {
  const state = STATES[status];
  return (
    <span role="status" aria-live="polite">
      {state ? <Badge variant={state.variant}>{state.label}</Badge> : null}
    </span>
  );
}
