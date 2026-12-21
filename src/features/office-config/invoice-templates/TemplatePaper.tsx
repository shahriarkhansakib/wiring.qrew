"use client";

import React, { useMemo, useState } from "react";
import { useMyOffices, useTenantWorkspaceOffices } from "@/api";
import type { ClientFieldOption } from "@/components/invoice-document";
import { InvoicePaper } from "@/components/invoice-paper";
import { Alert, Stack } from "@/components/ui";
import type { InvoiceDocument } from "@/contracts";
import { buildPreviewInvoice } from "./template-helpers";

interface TemplatePaperProps {
  tenantId: string;
  officeId: string;
  templateName: string;
  document: InvoiceDocument;
  currency: string;
  clientFields: readonly ClientFieldOption[];
  paymentTerms?: string | null;
}

/** The document as an invoice prints it, filled with sample values. */
export function TemplatePaper({
  tenantId,
  officeId,
  templateName,
  document,
  currency,
  clientFields,
  paymentTerms,
}: TemplatePaperProps) {
  const mine = useMyOffices(tenantId);
  const own = mine.data?.find((office) => office.id === officeId);
  // Someone configuring an office they are not assigned to (a platform administrator).
  const all = useTenantWorkspaceOffices(mine.data && !own ? tenantId : "");
  const officeName = own?.name ?? all.data?.find((office) => office.id === officeId)?.name ?? "";
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const preview = useMemo(
    () => buildPreviewInvoice(document, { currency, today, clientFields, paymentTerms }),
    [document, currency, today, clientFields, paymentTerms],
  );

  if (!preview.ok) {
    return (
      <Alert variant="danger" title="The preview cannot be calculated" description={preview.message} />
    );
  }
  return (
    <Stack gap="3">
      <Alert variant="info" title="Sample values. Invoices fill in their own." />
      <InvoicePaper
        invoice={preview.invoice}
        meta={{ officeName, templateName, status: "draft", invoiceNumber: "DRAFT-0001" }}
      />
    </Stack>
  );
}
