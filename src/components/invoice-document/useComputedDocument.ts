"use client";

import { useMemo } from "react";
import { computeDocument, validateDocument, type DocumentError } from "@/lib/formula";
import { engineDocumentFor, type InvoiceDocument } from "@/lib/invoice-file-values";
import {
  buildTokenLabels,
  formatDocumentError,
  indexErrorsByLocation,
} from "./ops/formula-helpers";
import { completeDocumentNumbers, completeHeaderNumbers } from "./ops/numeric-input";
import type { InvoiceDocumentValues } from "./types";

/** Every number of the document as it is being edited, and its errors by place. */
export function useComputedDocument(
  document: InvoiceDocument,
  values: InvoiceDocumentValues | undefined,
  externalErrors: readonly DocumentError[] | undefined,
) {
  const expenseCategories = values?.expenseCategories;
  const labels = useMemo(
    () => buildTokenLabels(document, expenseCategories),
    [document, expenseCategories],
  );

  const { computed, engineErrors } = useMemo(() => {
    const templateRows = values?.templateRows;
    const headerValues =
      values?.headerValues && completeHeaderNumbers(document, values.headerValues);
    const engineDocument = engineDocumentFor(completeDocumentNumbers(document), headerValues);
    const errors: DocumentError[] = [
      ...validateDocument(engineDocument, { kind: values?.kind ?? "general", templateRows }),
    ];
    const result = computeDocument(engineDocument, {
      headerValues,
      templateRows,
      invoiceFields: values?.invoiceFields,
      minorDigits: values?.minorDigits ?? 2,
      resolveExpenseCategory: values?.resolveExpenseCategory,
    });
    if (!result.ok) errors.push(result.error);
    return { computed: result.ok ? result.value : null, engineErrors: errors };
  }, [document, values]);

  const errorsByLocation = useMemo(
    () =>
      indexErrorsByLocation(
        [...engineErrors, ...(externalErrors ?? [])].map((err) => ({
          ...err,
          message: formatDocumentError(err, labels),
        })),
      ),
    [engineErrors, externalErrors, labels],
  );

  return { labels, computed, errorsByLocation };
}
