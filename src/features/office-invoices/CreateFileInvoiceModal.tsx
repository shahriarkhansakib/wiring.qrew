"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { isApiError, useCreateInvoice, useInvoiceTemplates } from "@/api";
import { Alert, Button, EmptyState, Input, Modal, Select, Skeleton, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { creatableTemplates } from "./invoice-helpers";
import { InvoiceRecipientFields, type Recipient } from "./InvoiceRecipientFields";

export interface InvoicedFile {
  readonly id: string;
  readonly displayNumber: string;
  readonly clientId: string | null;
  readonly clientName: string | null;
}

interface CreateFileInvoiceModalProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly file: InvoicedFile;
  readonly clientsEnabled: boolean;
  readonly canOpenBuilder: boolean;
  readonly onClose: () => void;
}

/** Starts a draft for one file from a published file template. */
export function CreateFileInvoiceModal({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  file,
  clientsEnabled,
  canOpenBuilder,
  onClose,
}: CreateFileInvoiceModalProps) {
  const router = useRouter();
  const templates = useInvoiceTemplates(tenantId, officeId);
  const create = useCreateInvoice(tenantId, officeId);
  const [picked, setPicked] = useState<string | null>(null);
  const [recipient, setRecipient] = useState<Recipient>({ clientId: null, recipientName: null });

  const choices = creatableTemplates(templates.data?.items ?? [], "file");
  const templateId = picked ?? choices[0]?.id ?? "";
  const details = isApiError(create.error) ? create.error.details : [];
  const fieldError = (field: string) => details.find((d) => d.field === field)?.message;

  const submit = () => {
    const name = recipient.recipientName?.trim();
    create.mutate(
      {
        templateId,
        fileId: file.id,
        // The file's own client is taken by the server.
        ...(!file.clientId && recipient.clientId ? { clientId: recipient.clientId } : {}),
        ...(!file.clientId && name ? { recipientName: name } : {}),
      },
      {
        onSuccess: (invoice) => {
          // Leaving with the dialog open freezes the page (#298).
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
      title={`Create invoice for ${file.displayNumber}`}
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
          title="No published file template"
          description="Create an invoice template of kind File and publish it, then create the invoice here."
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
            error={fieldError("templateId") ?? fieldError("fileId")}
            options={choices.map((t) => ({
              value: t.id,
              label: t.isDefault ? `${t.name} (default)` : t.name,
            }))}
            onChange={(e) => setPicked(e.target.value)}
          />
          {file.clientId ? (
            <Input label="Client" value={file.clientName ?? ""} readOnly />
          ) : (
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
          )}
        </Stack>
      )}
    </Modal>
  );
}
