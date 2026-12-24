"use client";

import React, { useEffect, useState } from "react";
import { isApiError, useInvoiceNumberPreview, useSaveInvoiceNumbering } from "@/api";
import { NumberFormatField, type NumberFormatErrors } from "@/components/number-format";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Section, Stack } from "@/components/ui";
import {
  DEFAULT_INVOICE_NUMBERING,
  InvoiceNumberingSchema,
  type InvoiceNumbering,
  type InvoiceTemplateDto,
} from "@/contracts";
import {
  conflictingSeries,
  numberingDetailErrors,
  toNumberingRequest,
  type NumberSeries,
} from "./template-helpers";
import { sameData } from "@/lib/same-data";
import styles from "./InvoiceTemplates.module.css";

interface NumberingPanelProps {
  tenantId: string;
  officeId: string;
  template: InvoiceTemplateDto;
  readOnly: boolean;
  canPreview: boolean;
  /** There are format changes that are not saved. */
  onDirtyChange?: (dirty: boolean) => void;
}

const SERIES: { key: NumberSeries; title: string; description: string }[] = [
  { key: "draft", title: "Draft numbers", description: "Given to an invoice when it is created." },
  { key: "issued", title: "Issued numbers", description: "Given when an invoice is issued." },
];

export function NumberingPanel({
  tenantId,
  officeId,
  template,
  readOnly,
  canPreview,
  onDirtyChange,
}: NumberingPanelProps) {
  const { showToast } = useUiFeedback();
  const save = useSaveInvoiceNumbering(tenantId, officeId);
  const preview = useInvoiceNumberPreview(tenantId, officeId, template.id, canPreview);
  const [saved, setSaved] = useState<InvoiceNumbering>(template.numbering);
  const [numbering, setNumbering] = useState<InvoiceNumbering>(template.numbering);
  const [errors, setErrors] = useState<Partial<Record<NumberSeries, NumberFormatErrors>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const dirty = !sameData(numbering, saved);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  async function submit() {
    setErrors({});
    setFormError(null);
    const request = toNumberingRequest(numbering);
    // The fields already show why.
    if (!InvoiceNumberingSchema.safeParse(request).success) return;
    try {
      const result = await save.mutateAsync({ templateId: template.id, body: request });
      setSaved(result.numbering);
      setNumbering(result.numbering);
      showToast("Numbering saved", "success");
    } catch (cause) {
      if (!isApiError(cause)) {
        setFormError("Could not save the numbering.");
      } else if (cause.code === "INVOICE_NUMBER_FORMAT_CONFLICT") {
        setErrors(
          Object.fromEntries(
            conflictingSeries(saved, request).map((series) => [series, { format: cause.message }]),
          ),
        );
      } else {
        const fieldErrors = numberingDetailErrors(cause.details);
        setErrors(fieldErrors);
        if (Object.keys(fieldErrors).length === 0) setFormError(cause.message);
      }
    }
  }

  return (
    <Stack gap="4">
      {formError ? <Alert variant="danger" title={formError} /> : null}
      <p className={styles.muted}>Numbering applies at once and is not part of a version.</p>
      {SERIES.map(({ key, title, description }) => (
        <Section key={key} title={title} description={description}>
          <Stack gap="3">
            <NumberFormatField
              value={{ ...numbering[key], prefix: template.code }}
              defaultFormat={DEFAULT_INVOICE_NUMBERING[key].format}
              hidePrefix
              allowFileNo={template.kind === "file"}
              disabled={readOnly}
              errors={errors[key]}
              nextNumber={
                sameData(numbering[key], saved[key]) ? preview.data?.[key] : undefined
              }
              onChange={({ format, resetPeriod }) => {
                setErrors((current) => ({ ...current, [key]: undefined }));
                setNumbering((current) => ({ ...current, [key]: { format, resetPeriod } }));
              }}
            />
          </Stack>
        </Section>
      ))}
      {readOnly ? null : (
        <div>
          <Button variant="primary" size="sm" disabled={save.isPending} onClick={() => void submit()}>
            Save numbering
          </Button>
        </div>
      )}
    </Stack>
  );
}
