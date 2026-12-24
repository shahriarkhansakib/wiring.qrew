"use client";

import React, { useMemo, useState } from "react";
import { isApiError, useCreateInvoiceTemplate, useUpdateInvoiceTemplate } from "@/api";
import { Alert, Button, Input, Modal, Select, Stack, Textarea } from "@/components/ui";
import { CreateInvoiceTemplateRequestSchema, type InvoiceTemplateListItemDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import {
  KIND_LABELS,
  templateCurrencyOptions,
  templateFieldErrors,
  type TemplateFieldErrors,
} from "./template-helpers";
import { useTemplateOfficeCurrency } from "./useTemplateOfficeCurrency";

export type TemplateFormMode =
  | { kind: "create" }
  | { kind: "duplicate"; template: InvoiceTemplateListItemDto }
  | { kind: "rename"; template: InvoiceTemplateListItemDto };

interface TemplateFormModalProps {
  tenantId: string;
  officeId: string;
  mode: TemplateFormMode;
  onClose: () => void;
  onCreated: (templateId: string) => void;
}

const TITLES = { create: "New template", duplicate: "Duplicate template", rename: "Edit template" };

export function TemplateFormModal({
  tenantId,
  officeId,
  mode,
  onClose,
  onCreated,
}: TemplateFormModalProps) {
  const terms = useTerms();
  const create = useCreateInvoiceTemplate(tenantId, officeId);
  const update = useUpdateInvoiceTemplate(tenantId, officeId);
  const source = mode.kind === "create" ? null : mode.template;
  const [name, setName] = useState(
    mode.kind === "duplicate" ? `${mode.template.name} (copy)` : (source?.name ?? ""),
  );
  const [code, setCode] = useState(mode.kind === "rename" ? mode.template.code : "");
  const [description, setDescription] = useState(source?.description ?? "");
  // A copy keeps its source's kind, and a kind never changes after creation.
  const [kind, setKind] = useState<"general" | "file">(source?.kind === "file" ? "file" : "general");
  const officeCurrency = useTemplateOfficeCurrency(tenantId, officeId);
  // Empty until chosen: the source's, else the office's.
  const [pickedCurrency, setPickedCurrency] = useState("");
  const currency = pickedCurrency || source?.currency || officeCurrency || "";
  const currencyFixed = mode.kind === "rename" && !mode.template.canChangeCurrencyAndType;
  const currencyOptions = useMemo(
    () => templateCurrencyOptions(officeCurrency, terms.office),
    [officeCurrency, terms.office],
  );
  const [errors, setErrors] = useState<TemplateFieldErrors>({});
  const pending = create.isPending || update.isPending;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = CreateInvoiceTemplateRequestSchema.safeParse({
      name,
      code,
      description,
      kind,
      ...(pickedCurrency ? { currency: pickedCurrency } : {}),
      ...(mode.kind === "duplicate" ? { sourceTemplateId: mode.template.id } : {}),
    });
    if (!parsed.success) {
      const next: TemplateFieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "name") next.name ??= "Enter a name (up to 120 characters).";
        if (field === "code") next.code ??= "1 to 16 letters, numbers, hyphens or underscores.";
        if (field === "description") next.description ??= "Keep it under 500 characters.";
      }
      setErrors(next);
      return;
    }
    setErrors({});
    try {
      if (mode.kind === "rename") {
        const body = {
          name: parsed.data.name,
          code: parsed.data.code,
          description: parsed.data.description,
          ...(pickedCurrency && pickedCurrency !== mode.template.currency
            ? { currency: parsed.data.currency }
            : {}),
        };
        await update.mutateAsync({ templateId: mode.template.id, body });
        onClose();
      } else {
        const created = await create.mutateAsync(parsed.data);
        onClose();
        onCreated(created.id);
      }
    } catch (error) {
      setErrors(isApiError(error) ? templateFieldErrors(error) : { form: "Something went wrong" });
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      closeDisabled={pending}
      title={TITLES[mode.kind]}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" form="template-form" disabled={pending}>
            {mode.kind === "rename" ? "Save" : "Create"}
          </Button>
        </>
      }
    >
      <form id="template-form" onSubmit={(event) => void submit(event)} noValidate>
        <Stack gap="4">
          {errors.form ? <Alert variant="danger" title={errors.form} /> : null}
          <Input
            label="Name"
            value={name}
            maxLength={120}
            error={errors.name}
            onChange={(e) => setName(e.target.value)}
          />
          {mode.kind === "create" ? (
            <Select
              label="Kind"
              value={kind}
              options={[
                { value: "general", label: KIND_LABELS.general },
                { value: "file", label: KIND_LABELS.file },
              ]}
              hint="A file template reads values from a file. The kind cannot be changed later."
              onChange={(e) => setKind(e.target.value === "file" ? "file" : "general")}
            />
          ) : null}
          <Select
            label="Currency"
            value={currency}
            options={currencyOptions}
            disabled={currencyFixed}
            error={errors.currency}
            hint={
              currencyFixed
                ? "This template already has invoices, so its currency cannot change. Duplicate it to bill in another one."
                : "Every invoice made from this template is in this currency."
            }
            onChange={(e) => setPickedCurrency(e.target.value)}
          />
          <Input
            label="Code"
            value={code}
            maxLength={16}
            error={errors.code}
            hint="Also the {PREFIX} of this template's invoice numbers."
            onChange={(e) => setCode(e.target.value)}
          />
          <Textarea
            label="Description"
            value={description}
            maxLength={500}
            error={errors.description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Stack>
      </form>
    </Modal>
  );
}
