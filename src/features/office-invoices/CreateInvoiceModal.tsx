"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { isApiError, useCreateInvoice, useInvoiceTemplates } from "@/api";
import { Alert, Button, EmptyState, Modal, Select, Skeleton, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import { creatableTemplates } from "./invoice-helpers";
import { InvoiceRecipientFields, type Recipient } from "./InvoiceRecipientFields";

interface CreateInvoiceModalProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly clientsEnabled: boolean;
  readonly canOpenBuilder: boolean;
  readonly onClose: () => void;
}

export function CreateInvoiceModal({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  clientsEnabled,
  canOpenBuilder,
  onClose,
}: CreateInvoiceModalProps) {
  const router = useRouter();
  const terms = useTerms();
  const templates = useInvoiceTemplates(tenantId, officeId);
  const create = useCreateInvoice(tenantId, officeId);
  const [picked, setPicked] = useState<string | null>(null);
  const [recipient, setRecipient] = useState<Recipient>({ clientId: null, recipientName: null });

  const choices = creatableTemplates(templates.data?.items ?? []);
  const templateId = picked ?? choices[0]?.id ?? "";
  const forbidden = isApiError(templates.error) && templates.error.status === 403;
  const details = isApiError(create.error) ? create.error.details : [];
  const fieldError = (field: string) => details.find((d) => d.field === field)?.message;

  const submit = () => {
    const name = recipient.recipientName?.trim();
    create.mutate(
      {
        templateId,
        ...(recipient.clientId ? { clientId: recipient.clientId } : {}),
        ...(name ? { recipientName: name } : {}),
      },
      {
        onSuccess: (invoice) => {
          onClose();
          router.push(routes.officeInvoice(tenantSlug, officeSlug, invoice.id));
        },
      },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="New invoice"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!templateId || create.isPending} onClick={submit}>
            {create.isPending ? "Creating…" : "Create draft"}
          </Button>
        </>
      }
    >
      {templates.isLoading ? (
        <Skeleton height="160px" />
      ) : forbidden ? (
        <Alert
          variant="info"
          title="Invoice templates are not available"
          description={`Invoice templates are not enabled for this ${terms.office}, or you cannot use them.`}
        />
      ) : templates.error ? (
        <Alert
          variant="danger"
          title="Could not load templates"
          description={templates.error.message}
          action={
            <Button size="sm" variant="secondary" onClick={() => void templates.refetch()}>
              Retry
            </Button>
          }
        />
      ) : choices.length === 0 ? (
        <EmptyState
          icon="invoice"
          title="No published template"
          description="An invoice starts from a published template."
          action={
            canOpenBuilder ? (
              <Link href={routes.officeAdmin(tenantSlug as TenantSlug, officeSlug as OfficeSlug, "invoice-templates")}>
                Open the template builder
              </Link>
            ) : undefined
          }
        />
      ) : (
        <Stack gap="4">
          {create.error ? (
            <Alert variant="danger" title="Could not create the invoice" description={create.error.message} />
          ) : null}
          <Select
            label="Template"
            value={templateId}
            error={fieldError("templateId")}
            options={choices.map((t) => ({
              value: t.id,
              label: t.isDefault ? `${t.name} (default)` : t.name,
            }))}
            onChange={(e) => setPicked(e.target.value)}
          />
          <InvoiceRecipientFields
            tenantId={tenantId}
            officeId={officeId}
            clientsEnabled={clientsEnabled}
            value={recipient}
            clearOnSwitch
            onChange={setRecipient}
            clientError={fieldError("clientId")}
            nameError={fieldError("recipientName")}
          />
        </Stack>
      )}
    </Modal>
  );
}
