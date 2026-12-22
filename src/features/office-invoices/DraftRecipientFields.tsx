"use client";

import React from "react";
import { Alert, Input, Stack } from "@/components/ui";
import type { FileDto } from "@/contracts";
import { InvoiceRecipientFields } from "./InvoiceRecipientFields";

type DraftRecipientFieldsProps = React.ComponentProps<typeof InvoiceRecipientFields> & {
  /** The invoice's file, when the invoice has one and the person may read it. */
  readonly file?: FileDto;
};

/** A file with a client fixes who is billed; the picker stays only to move a draft back to them. */
export function DraftRecipientFields({ file, ...fields }: DraftRecipientFieldsProps) {
  if (!file?.clientId) return <InvoiceRecipientFields {...fields} />;
  if (fields.value.clientId === file.clientId) {
    return <Input label="Client" value={file.clientName ?? ""} readOnly error={fields.clientError} />;
  }
  return (
    <Stack gap="3">
      <Alert
        variant="warning"
        title={`This file is now billed to ${file.clientName ?? "another client"}`}
        description="Choose that client before saving or issuing."
      />
      <InvoiceRecipientFields {...fields} />
    </Stack>
  );
}
