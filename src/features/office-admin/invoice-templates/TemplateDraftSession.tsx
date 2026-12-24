"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  isApiError,
  useCommerceOfficeSettings,
  useSaveInvoiceTemplateDraft,
  useSetupFieldDefinitions,
  useSetupScope,
} from "@/api";
import {
  completeDocumentNumbers,
  InvoiceDocumentEditor,
  saveErrorReasons,
  READ_ONLY_CAPABILITIES,
  useDocumentAutosave,
  useFileSources,
  FileSourcesAlert,
  type ClientFieldOption,
} from "@/components/invoice-document";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Badge, Button, ConfirmDialog, Stack, Tabs } from "@/components/ui";
import {
  CURRENCY_MINOR_UNITS,
  type InvoiceDocument,
  type InvoiceProblem,
  type InvoiceTemplateDto,
} from "@/contracts";
import { SAMPLE_EXPENSE } from "./preview-helpers";
import { NumberingPanel } from "./NumberingPanel";
import { PublishDialog } from "./PublishDialog";
import { SaveStatus } from "./SaveStatus";
import {
  KIND_LABELS,
  problemAnchor,
  refusedChange,
  templateCapabilities,
} from "./template-helpers";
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
  onBack: () => void;
  onReload: () => void;
}

/** Which part was refused and why, when the server says so. */
function failureText(error: unknown, document: InvoiceDocument): string {
  if (isApiError(error) && error.details.length > 0) {
    return `${saveErrorReasons(error.details, document).join(". ")}.`;
  }
  return error instanceof Error ? error.message : "The request failed.";
}

/** The working draft on screen: it is the truth here, and the server only follows it. */
export function TemplateDraftSession({
  tenantId,
  officeId,
  template,
  permissions,
  onBack,
  onReload,
}: TemplateDraftSessionProps) {
  const { showToast } = useUiFeedback();
  const [document, setDocument] = useState<InvoiceDocument>(template.document);
  const [problems, setProblems] = useState<InvoiceProblem[]>(template.problems);
  const [tab, setTab] = useState("builder");
  const [publishing, setPublishing] = useState(false);
  // Publishing found that someone else saved since: the same as an autosave conflict.
  const [stale, setStale] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [numberingDirty, setNumberingDirty] = useState(false);
  const discarding = useRef(false);

  const saveDraft = useSaveInvoiceTemplateDraft(tenantId, officeId, template.id);
  const autosave = useDocumentAutosave<InvoiceDocument, InvoiceTemplateDto>({
    lockVersion: template.lockVersion,
    save: (next, lockVersion) => saveDraft({ lockVersion, document: next }),
    documentKey: template.id,
    onSaved: (saved) => setProblems(saved.problems),
    onLeaveUnsaved: () => {
      if (discarding.current) return;
      showToast(`Your last changes to "${template.name}" were not saved`, "danger", 8000);
    },
  });

  // Qrew has no platform route for the office's settings, so its currency is unknown there.
  const platform = useSetupScope() === "platform";
  const settings = useCommerceOfficeSettings(platform ? "" : tenantId, platform ? "" : officeId);
  const clientDefinitions = useSetupFieldDefinitions(tenantId, officeId, "customer");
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
  const { sources: fileSources, status: sourcesStatus } = useFileSources(
    tenantId,
    officeId,
    template.kind === "file",
  );
  const values = useMemo(
    () => ({
      ...fileSources,
      resolveExpenseCategory: () => SAMPLE_EXPENSE,
      currency,
      minorDigits: CURRENCY_MINOR_UNITS[currency as keyof typeof CURRENCY_MINOR_UNITS] ?? 2,
      kind: template.kind,
      clientFields,
    }),
    [currency, clientFields, template.kind, fileSources],
  );

  const archived = template.status === "archived";
  const conflict = stale || autosave.status === "conflict";
  const unsaveable = autosave.dirty && (conflict || autosave.status === "failed");
  const capabilities = useMemo(
    () => (archived || conflict ? READ_ONLY_CAPABILITIES : templateCapabilities(permissions)),
    [archived, conflict, permissions],
  );

  function change(next: InvoiceDocument) {
    // The hidden editor still hears Ctrl+Z.
    if (tab !== "builder" || publishing || archived || conflict) return;
    const refused = refusedChange(document, next, permissions);
    if (refused) {
      showToast(refused, "warning");
      return;
    }
    setDocument(next);
    autosave.schedule(completeDocumentNumbers(next));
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
    <Stack gap="2" className={styles.page}>
      <div className={styles.builderHeader}>
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => (unsaveable || numberingDirty ? setConfirmLeave(true) : onBack())}
          >
            Back to templates
          </Button>
        </div>
        <div className={styles.builderTitle}>
          <h1 className={styles.heading}>{template.name}</h1>
          <Badge variant="mono">{template.code}</Badge>
          <Badge variant="info">{KIND_LABELS[template.kind]}</Badge>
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
          title={
            isApiError(autosave.error) && autosave.error.code === "RECORD_ARCHIVED"
              ? "This template was archived"
              : "Someone else saved this draft"
          }
          description="Your latest changes were not saved over theirs. Reload to see the saved draft; your unsaved changes will be discarded."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                discarding.current = true;
                onReload();
              }}
            >
              Reload
            </Button>
          }
        />
      ) : null}
      {autosave.status === "failed" ? (
        <Alert
          variant="danger"
          title="Could not save the draft"
          description={`${failureText(autosave.error, document)} Your changes are still here.`}
          action={
            <Button variant="secondary" size="sm" onClick={() => void autosave.flush()}>
              Retry
            </Button>
          }
        />
      ) : null}

      <Tabs items={TABS} activeId={tab} onChange={setTab} ariaLabel="Template sections" />

      {/* Kept mounted so undo history and a half-typed formula survive a tab switch. */}
      <div hidden={tab !== "builder"}>
        <InvoiceDocumentEditor
          document={document}
          documentKey={template.id}
          onChange={change}
          values={values}
          capabilities={capabilities}
        />
      </div>
      {tab === "preview" ? (
        <TemplatePaper
          tenantId={tenantId}
          officeId={officeId}
          templateName={template.name}
          document={document}
          currency={currency}
          clientFields={clientFields}
          fileFields={fileSources.fileFields}
          paymentTerms={template.defaultPaymentTerms}
          interactive
        />
      ) : null}
      {tab === "versions" ? (
        <VersionsPanel
          tenantId={tenantId}
          officeId={officeId}
          template={template}
          currency={currency}
          clientFields={clientFields}
          fileFields={fileSources.fileFields}
        />
      ) : null}
      {template.kind === "file" ? <FileSourcesAlert {...sourcesStatus} /> : null}
      <div hidden={tab !== "numbering"}>
        <NumberingPanel
          tenantId={tenantId}
          officeId={officeId}
          template={template}
          readOnly={archived || !permissions.numbering}
          canPreview={permissions.numbering}
          onDirtyChange={setNumberingDirty}
        />
      </div>

      {publishing ? (
        <PublishDialog
          tenantId={tenantId}
          officeId={officeId}
          template={template}
          document={document}
          problems={problems}
          expenseCategories={fileSources.expenseCategories}
          autosave={autosave}
          onJump={jumpTo}
          onClose={() => setPublishing(false)}
          onStale={() => {
            setPublishing(false);
            setStale(true);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => {
          discarding.current = true;
          onBack();
        }}
        title="Leave without saving?"
        description={
          unsaveable
            ? "Your latest changes to this draft are not saved and will be lost."
            : "Your number format changes are not saved and will be lost. Save them on the Numbering tab."
        }
        confirmLabel="Leave"
        variant="danger"
      />
    </Stack>
  );
}
