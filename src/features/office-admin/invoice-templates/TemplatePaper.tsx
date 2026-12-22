"use client";

import React, { useMemo, useState } from "react";
import { useMyOffices, useTenantWorkspaceOffices } from "@/api";
import {
  isValidNumericInput,
  type ClientFieldOption,
  type FileFieldOption,
} from "@/components/invoice-document";
import {
  InvoicePaper,
  type InvoicePaperInteractiveCell,
  type InvoicePaperInteractiveHeaderInput,
  type InvoicePaperInteractiveProps,
} from "@/components/invoice-paper";
import { Alert, Button, Stack } from "@/components/ui";
import type { InvoiceDocument } from "@/contracts";
import { buildPreviewInvoice } from "./template-helpers";

interface TemplatePaperProps {
  tenantId: string;
  officeId: string;
  templateName: string;
  document: InvoiceDocument;
  currency: string;
  clientFields: readonly ClientFieldOption[];
  fileFields?: readonly FileFieldOption[];
  paymentTerms?: string | null;
  interactive?: boolean;
}

/** The document as an invoice prints it, filled with sample values. */
export function TemplatePaper({
  tenantId,
  officeId,
  templateName,
  document,
  currency,
  clientFields,
  fileFields,
  paymentTerms,
  interactive = false,
}: TemplatePaperProps) {
  const mine = useMyOffices(tenantId);
  const own = mine.data?.find((office) => office.id === officeId);
  // Someone configuring an office they are not assigned to (a platform administrator).
  const all = useTenantWorkspaceOffices(mine.data && !own ? tenantId : "");
  const officeName = own?.name ?? all.data?.find((office) => office.id === officeId)?.name ?? "";
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [headerOverrides, setHeaderOverrides] = useState<Record<string, string>>({});
  const [cellOverrides, setCellOverrides] = useState<Record<string, Record<string, string>>>({});

  const preview = useMemo(
    () =>
      buildPreviewInvoice(document, {
        currency,
        today,
        clientFields,
        fileFields,
        paymentTerms,
        ...(interactive ? { headerOverrides, cellOverrides } : {}),
      }),
    [document, currency, today, clientFields, fileFields, paymentTerms, interactive, headerOverrides, cellOverrides],
  );

  const hasOverrides =
    Object.keys(headerOverrides).length > 0 || Object.keys(cellOverrides).length > 0;

  const interactiveProps = useMemo<InvoicePaperInteractiveProps | undefined>(() => {
    if (!interactive) return undefined;

    const headerInputs: Record<string, InvoicePaperInteractiveHeaderInput> = {};
    for (const cell of document.header.cells) {
      if (cell.source.kind !== "input") continue;
      const inputType = cell.source.type;
      const currentVal =
        cell.id in headerOverrides ? (headerOverrides[cell.id] ?? "") : cell.source.defaultValue;
      headerInputs[cell.id] = {
        type: inputType,
        value: currentVal,
        onChange: (nextVal) => {
          if (inputType === "number" && !isValidNumericInput(nextVal)) return;
          setHeaderOverrides((prev) => ({ ...prev, [cell.id]: nextVal }));
        },
      };
    }

    const editableCells: Record<string, InvoicePaperInteractiveCell> = {};
    for (const section of document.sections) {
      for (const row of section.rows) {
        if (row.locked) continue;
        for (const col of document.columns) {
          if (col.type === "serial") continue;
          const isCalculated =
            col.formula !== null || (col.role === "amount" && row.formula !== null);
          if (isCalculated) continue;
          const rowOverride = cellOverrides[row.id];
          const currentVal =
            rowOverride && col.id in rowOverride
              ? (rowOverride[col.id] ?? "")
              : (row.cells[col.id] ?? "");
          editableCells[`${row.id}:${col.id}`] = {
            value: currentVal,
            options: col.type === "select" ? col.options : undefined,
            onChange: (nextVal) => {
              if (col.type === "number" && !isValidNumericInput(nextVal)) return;
              setCellOverrides((prev) => ({
                ...prev,
                [row.id]: { ...(prev[row.id] ?? {}), [col.id]: nextVal },
              }));
            },
          };
        }
      }
    }

    return { headerInputs, editableCells };
  }, [interactive, document, headerOverrides, cellOverrides]);

  if (!preview.ok) {
    return (
      <Alert variant="danger" title="The preview cannot be calculated" description={preview.message} />
    );
  }
  return (
    <Stack gap="3">
      <Alert
        variant="info"
        title={
          interactive
            ? "Interactive preview. Type sample values to test formulas without changing your draft."
            : "Sample values. Invoices fill in their own."
        }
        action={
          interactive && hasOverrides ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setHeaderOverrides({});
                setCellOverrides({});
              }}
            >
              Reset sample values
            </Button>
          ) : undefined
        }
      />
      <InvoicePaper
        invoice={preview.invoice}
        meta={{ officeName, templateName, status: "draft", invoiceNumber: "DRAFT-0001" }}
        interactive={interactiveProps}
      />
    </Stack>
  );
}
