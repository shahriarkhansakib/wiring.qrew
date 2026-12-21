"use client";

import React, { useMemo, useState } from "react";
import {
  useCommerceFieldDefinitions,
  useCommerceOfficeSettings,
  useSaveInvoiceTemplateDraft,
} from "@/api";
import {
  InvoiceDocumentEditor,
  READ_ONLY_CAPABILITIES,
  useDocumentAutosave,
  type ClientFieldOption,
} from "@/components/invoice-document";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Badge, Button, Stack, Tabs } from "@/components/ui";
import {
  CURRENCY_MINOR_UNITS,
  type InvoiceDocument,
  type InvoiceProblem,
  type InvoiceTemplateDto,
} from "@/contracts";
import { NumberingPanel } from "./NumberingPanel";
import { PublishDialog } from "./PublishDialog";
import { SaveStatus } from "./SaveStatus";
import { problemAnchor, templateCapabilities } from "./template-helpers";
import { TemplatePaper } from "./TemplatePaper";
import type { TemplatePermissions } from "./useTemplatePermissions";
import { VersionsPanel } from "./VersionsPanel";
import styles from "./InvoiceTemplates.module.css";

const TABS = [
  { id: "builder", label: "Builder" },
  { id: "preview", label: "Preview" },
  { id: "versions", label: "Versions" },
  { id: "numbering", label: "Numbering" },
];

interface TemplateDraftSessionProps {
  tenantId: string;
  officeId: string;
  template: InvoiceTemplateDto;
  permissions: TemplatePermissions;
  back: React.ReactNode;
  onReload: () => void;
}

/** The working draft on screen: it is the truth here, and the server only follows it. */
export function TemplateDraftSession({
  tenantId,
  officeId,
  template,
  permissions,
  back,
  onReload,
}: TemplateDraftSessionProps) {
  const { showToast } = useUiFeedback();
  const [document, setDocument] = useState<InvoiceDocument>(template.document);
  const [problems, setProblems] = useState<InvoiceProblem[]>(template.problems);
  const [tab, setTab] = useState("builder");
  const [publishing, setPublishing] = useState(false);

  const saveDraft = useSaveInvoiceTemplateDraft(tenantId, officeId, template.id);
  const autosave = useDocumentAutosave<InvoiceDocument, InvoiceTemplateDto>({
    lockVersion: template.lockVersion,
    save: (next, lockVersion) => saveDraft({ lockVersion, document: next }),
    onSaved: (saved) => setProblems(saved.problems),
    onLeaveUnsaved: () =>
      showToast(`Your last changes to "${template.name}" were not saved`, "danger", 8000),
  });

  const settings = useCommerceOfficeSettings(tenantId, officeId);
  const clientDefinitions = useCommerceFieldDefinitions(tenantId, officeId, "customer");
  const currency = settings.data?.currency ?? "USD";
  const clientFields = useMemo<ClientFieldOption[]>(
    () => [
      { key: "name", label: "Name" },
      { key: "phone", label: "Phone" },
      { key: "email", label: "Email" },
      ...(clientDefinitions.data ?? [])
        .filter((field) => !field.retiredAt)
        .map((field) => ({ key: field.key, label: field.label })),
    ],
    [clientDefinitions.data],
  );
  const values = useMemo(
    () => ({
      currency,
      minorDigits: CURRENCY_MINOR_UNITS[currency as keyof typeof CURRENCY_MINOR_UNITS] ?? 2,
      kind: template.kind,
      clientFields,
    }),
    [currency, clientFields, template.kind],
  );

  const archived = template.status === "archived";
  const conflict = autosave.status === "conflict";
  const capabilities = useMemo(
    () => (archived || conflict ? READ_ONLY_CAPABILITIES : templateCapabilities(permissions)),
    [archived, conflict, permissions],
  );

  function change(next: InvoiceDocument) {
    setDocument(next);
    autosave.schedule(next);
  }

  function jumpTo(problem: InvoiceProblem) {
    setPublishing(false);
    setTab("builder");
    const anchor = problemAnchor(problem.location);
    // After the dialog has closed and the builder tab has rendered.
    setTimeout(() => {
      const target = anchor
        ? window.document.querySelector<HTMLElement>(`[data-location="${CSS.escape(anchor)}"]`)
        : null;
      target?.scrollIntoView({ block: "center" });
      target?.querySelector<HTMLElement>("input, button, select")?.focus({ preventScroll: true });
    }, 50);
  }

  return (
    <Stack gap="4" className={styles.page}>
      <div className={styles.builderHeader}>
        <div>{back}</div>
        <div className={styles.builderTitle}>
          <h1 className={styles.heading}>{template.name}</h1>
          <Badge variant="mono">{template.code}</Badge>
          <Badge variant="neutral">
            {template.latestVersionNo > 0 ? `v${template.latestVersionNo}` : "Not published"}
          </Badge>
        </div>
        <div className={styles.builderActions}>
          <SaveStatus status={autosave.status} />
          {permissions.publish && !archived ? (
            <Button
              variant="primary"
              size="sm"
              disabled={conflict}
              onClick={() => setPublishing(true)}
            >
              Publish
            </Button>
          ) : null}
        </div>
      </div>

      {archived ? (
        <Alert variant="info" title="This template is archived and read-only. Restore it to edit." />
      ) : null}
      {conflict ? (
        <Alert
          variant="warning"
          title="Someone else saved this draft"
          description="Your latest changes were not saved over theirs. Reload to see the saved draft; your unsaved changes will be discarded."
          action={
            <Button variant="secondary" size="sm" onClick={onReload}>
              Reload
            </Button>
          }
        />
      ) : null}
      {autosave.status === "failed" ? (
        <Alert
          variant="danger"
          title="Could not save the draft"
          description={`${autosave.error instanceof Error ? autosave.error.message : "The request failed."} Your changes are still here.`}
          action={
            <Button variant="secondary" size="sm" onClick={() => void autosave.flush()}>
              Retry
            </Button>
          }
        />
      ) : null}

      <Tabs items={TABS} activeId={tab} onChange={setTab} ariaLabel="Template sections" />

      {tab === "builder" ? (
        <InvoiceDocumentEditor
          document={document}
          onChange={change}
          values={values}
          capabilities={capabilities}
        />
      ) : null}
      {tab === "preview" ? (
        <TemplatePaper
          tenantId={tenantId}
          officeId={officeId}
          templateName={template.name}
          document={document}
          currency={currency}
          clientFields={clientFields}
          paymentTerms={template.defaultPaymentTerms}
        />
      ) : null}
      {tab === "versions" ? (
        <VersionsPanel
          tenantId={tenantId}
          officeId={officeId}
          template={template}
          currency={currency}
          clientFields={clientFields}
        />
      ) : null}
      {tab === "numbering" ? (
        <NumberingPanel
          tenantId={tenantId}
          officeId={officeId}
          template={template}
          readOnly={archived || !permissions.numbering}
          canPreview={permissions.numbering}
        />
      ) : null}

      {publishing ? (
        <PublishDialog
          tenantId={tenantId}
          officeId={officeId}
          template={template}
          document={document}
          problems={problems}
          autosave={autosave}
          onJump={jumpTo}
          onClose={() => setPublishing(false)}
        />
      ) : null}
    </Stack>
  );
}
