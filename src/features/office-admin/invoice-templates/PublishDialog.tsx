"use client";

import React, { useState } from "react";
import { isApiError, useInvoiceTemplateVersion, usePublishInvoiceTemplate } from "@/api";
import {
  buildTokenLabels,
  type AutosaveStatus,
  type ExpenseCategoryOption,
} from "@/components/invoice-document";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Modal, Skeleton, Stack, Textarea } from "@/components/ui";
import type { InvoiceDocument, InvoiceProblem, InvoiceTemplateDto } from "@/contracts";
import { describeProblemPlace, diffTemplateDocuments, problemMessage } from "./template-helpers";
import styles from "./InvoiceTemplates.module.css";

interface PublishDialogProps {
  expenseCategories?: readonly ExpenseCategoryOption[];
  tenantId: string;
  officeId: string;
  template: InvoiceTemplateDto;
  document: InvoiceDocument;
  problems: readonly InvoiceProblem[];
  autosave: {
    status: AutosaveStatus;
    flush: () => Promise<boolean>;
    getLockVersion: () => number;
  };
  onJump: (problem: InvoiceProblem) => void;
  onClose: () => void;
  onStale: () => void;
}

const CHANGE_WORDS = { added: "Added", removed: "Removed", changed: "Changed" };

export function PublishDialog({
  tenantId,
  officeId,
  template,
  document,
  problems,
  autosave,
  onJump,
  onClose,
  onStale,
  expenseCategories,
}: PublishDialogProps) {
  const { showToast } = useUiFeedback();
  const publish = usePublishInvoiceTemplate(tenantId, officeId);
  const latest = useInvoiceTemplateVersion(
    tenantId,
    officeId,
    template.id,
    template.latestVersionNo > 0 ? template.latestVersionNo : null,
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const labels = buildTokenLabels(document, expenseCategories);
  const changes = latest.data ? diffTemplateDocuments(latest.data.document, document) : [];
  const comparing = template.latestVersionNo > 0 && latest.isPending;
  const unchanged = Boolean(latest.data) && changes.length === 0;
  // The server's problems are for the last saved draft, so wait for the save to judge them.
  const saving = autosave.status === "pending" || autosave.status === "saving";

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (!(await autosave.flush())) {
        setError("The draft is not saved yet, so it cannot be published.");
        return;
      }
      const version = await publish.mutateAsync({
        templateId: template.id,
        body: {
          lockVersion: autosave.getLockVersion(),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      });
      showToast(`Published version ${version.versionNo}`, "success");
      onClose();
    } catch (cause) {
      if (isApiError(cause) && cause.code === "STALE_LOCK_VERSION") {
        onStale();
        return;
      }
      setError(isApiError(cause) ? cause.message : "Could not publish the template.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      closeDisabled={busy}
      title={`Publish version ${template.latestVersionNo + 1}`}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={busy || saving || comparing || unchanged || problems.length > 0}
            onClick={() => void submit()}
          >
            Publish
          </Button>
        </>
      }
    >
      <Stack gap="4">
        {error ? <Alert variant="danger" title={error} /> : null}

        {problems.length > 0 ? (
          <Stack gap="2">
            <Alert
              variant="danger"
              title={`Fix ${problems.length} formula ${problems.length === 1 ? "error" : "errors"} before publishing`}
            />
            <ul className={styles.list}>
              {problems.map((problem, index) => (
                <li key={index}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={styles.problem}
                    onClick={() => onJump(problem)}
                  >
                    <strong>{describeProblemPlace(problem.location, document)}:</strong>{" "}
                    {problemMessage(problem.message, labels)}
                  </Button>
                </li>
              ))}
            </ul>
          </Stack>
        ) : null}

        <Stack gap="2">
          <h3 className={styles.subheading}>
            {template.latestVersionNo > 0
              ? `Changes since version ${template.latestVersionNo}`
              : "First version of this template"}
          </h3>
          {comparing ? <Skeleton height="48px" /> : null}
          {latest.isError ? (
            <Alert variant="warning" title="The last version could not be loaded to compare." />
          ) : null}
          {unchanged ? <p className={styles.muted}>Nothing has changed.</p> : null}
          {changes.length > 0 ? (
            <ul className={styles.changes}>
              {changes.map((change, index) => (
                <li key={index}>
                  {CHANGE_WORDS[change.kind]} · {change.label}
                </li>
              ))}
            </ul>
          ) : null}
        </Stack>

        <Textarea
          label="Note (optional)"
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
        />
        <p className={styles.muted}>
          Existing invoices keep the version they were created with. New invoices use this one.
        </p>
      </Stack>
    </Modal>
  );
}
