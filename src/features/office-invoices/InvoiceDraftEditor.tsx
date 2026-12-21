"use client";

import React, { useMemo, useRef, useState } from "react";
import { useUpdateInvoice } from "@/api";
import { InvoiceDocumentEditor } from "@/components/invoice-document";
import { useDocumentAutosave } from "@/components/invoice-document/useDocumentAutosave";
import { InvoicePaper, type InvoicePaperMeta } from "@/components/invoice-paper";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Stack, Tabs } from "@/components/ui";
import type { InvoiceDto } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import {
  addsReservedRow,
  currentComputed,
  toEditorValues,
  toPayload,
  typedHeaderValues,
  withServerRowFlags,
} from "./draft-state";
import { toCapabilities, toDraft, toSaveError, type InvoiceDraft } from "./invoice-helpers";
import { InvoiceRecipientFields } from "./InvoiceRecipientFields";
import styles from "./OfficeInvoices.module.css";
import { TemplateUpgradeNotice } from "./TemplateUpgradeNotice";
import type { useInvoiceAccess } from "./useInvoiceAccess";

interface InvoiceDraftEditorProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceDto;
  readonly access: ReturnType<typeof useInvoiceAccess>;
  readonly paperMeta: InvoicePaperMeta;
  /** Fetches the draft again and remounts the editor with it. */
  /** Resolves `false` when the draft could not be fetched. */
  readonly onReload: () => Promise<boolean>;
}

export function InvoiceDraftEditor({
  tenantId,
  officeId,
  invoice,
  access,
  paperMeta,
  onReload,
}: InvoiceDraftEditorProps) {
  const { showToast } = useUiFeedback();
  const update = useUpdateInvoice(tenantId, officeId, invoice.id);
  const [saved, setSaved] = useState(invoice);
  const [draft, setDraft] = useState<InvoiceDraft>(() => toDraft(invoice));
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  /** Set when the person chose to drop their edits, so leaving does not report them as lost. */
  const discarding = useRef(false);

  const autosave = useDocumentAutosave<InvoiceDraft, InvoiceDto>({
    lockVersion: invoice.lockVersion,
    documentKey: invoice.id,
    save: (payload, lockVersion) => update.mutateAsync({ ...payload, lockVersion }),
    onSaved: (result, { isLatest }) => {
      setSaved(result);
      if (!isLatest) return;
      setDraft((local) => {
        const document = withServerRowFlags(local.document, result.document);
        return document === local.document ? local : { ...local, document };
      });
    },
    onLeaveUnsaved: () => {
      if (!discarding.current) showToast("Your last invoice edits were not saved.", "danger");
    },
  });

  const change = (patch: Partial<InvoiceDraft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    autosave.schedule(toPayload(next));
    if (patch.document && addsReservedRow(draft.document, patch.document)) void autosave.flush();
  };

  const capabilities = useMemo(() => toCapabilities(access), [access]);
  const values = useMemo(() => toEditorValues(draft, saved), [draft, saved]);
  const hasUnsavedEdits = autosave.dirty || autosave.status === "failed";
  const computed = useMemo(
    () => currentComputed(draft, saved, hasUnsavedEdits),
    [draft, saved, hasUnsavedEdits],
  );
  const failure = autosave.status === "failed" ? toSaveError(autosave.error) : null;
  const rowErrors = failure?.lockedRowIds.map((rowId) => ({
    code: "TYPE_MISMATCH" as const,
    message: "This row is locked, so its values cannot change.",
    location: { kind: "row" as const, sectionId: null, rowId },
  }));

  const statusText =
    autosave.status === "conflict"
      ? "Not saved"
      : autosave.status === "failed"
        ? "Not saved"
        : autosave.dirty
          ? "Saving…"
          : "All changes saved";

  return (
    <Stack gap="4">
      {autosave.status === "conflict" ? (
        <Alert
          variant="danger"
          title="Someone else changed this invoice"
          description="Autosave has stopped. Reloading replaces your unsaved edits with the latest version."
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                discarding.current = true;
                void onReload().then((ok) => {
                  if (ok) return;
                  discarding.current = false;
                  showToast("Could not reload this invoice.", "danger");
                });
              }}
            >
              Reload
            </Button>
          }
        />
      ) : null}
      {failure ? (
        <Alert
          variant="danger"
          title={failure.title}
          description={failure.description}
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                autosave.schedule(toPayload(draft));
                void autosave.flush();
              }}
            >
              Retry
            </Button>
          }
        />
      ) : null}

      <TemplateUpgradeNotice
        tenantId={tenantId}
        officeId={officeId}
        invoice={saved}
        hasUnsavedEdits={hasUnsavedEdits}
        onApplied={() => void onReload()}
      />

      <div className={styles.statusBar}>
        <span role="status">{statusText}</span>
        <span className={styles.total}>
          {computed ? formatMoney(computed.totalMinor, computed.currency) : "Total unavailable"}
        </span>
      </div>

      <Tabs
        ariaLabel="Invoice views"
        activeId={tab}
        onChange={(id) => setTab(id === "preview" ? "preview" : "edit")}
        items={[
          { id: "edit", label: "Edit" },
          { id: "preview", label: "Preview" },
        ]}
      />

      {tab === "preview" ? (
        computed ? (
          <InvoicePaper invoice={computed} meta={paperMeta} />
        ) : (
          <Alert variant="warning" title="Fix the formula errors to preview this invoice" />
        )
      ) : (
        <>
          <Stack gap="3" className={styles.panel}>
            <InvoiceRecipientFields
              tenantId={tenantId}
              officeId={officeId}
              clientsEnabled={access.clients}
              value={{ clientId: draft.clientId, recipientName: draft.recipientName }}
              clientName={saved.billedTo}
              clientError={failure?.fields.clientId}
              nameError={failure?.fields.recipientName}
              onChange={change}
            />
            <div className={styles.formGrid}>
              <Input
                type="date"
                label="Due date"
                value={draft.dueDate ?? ""}
                error={failure?.fields.dueDate}
                onChange={(e) => change({ dueDate: e.target.value || null })}
              />
              <Input
                label="Payment terms"
                value={draft.paymentTerms ?? ""}
                maxLength={500}
                error={failure?.fields.paymentTerms}
                onChange={(e) => change({ paymentTerms: e.target.value })}
              />
              <Input
                label="Exchange rate"
                value={draft.exchangeRate ?? ""}
                inputMode="decimal"
                error={failure?.fields.exchangeRate}
                onChange={(e) => change({ exchangeRate: e.target.value })}
              />
            </div>
          </Stack>

          <InvoiceDocumentEditor
            document={draft.document}
            onChange={(document) => change({ document })}
            values={values}
            onChangeValues={(next) =>
              change({ headerValues: typedHeaderValues(draft.document, next.headerValues ?? {}) })
            }
            errors={rowErrors}
            capabilities={capabilities}
          />
        </>
      )}
    </Stack>
  );
}
