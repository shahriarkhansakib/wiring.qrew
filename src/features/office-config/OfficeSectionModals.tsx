"use client";

import React from "react";
import { isApiError, useOfficeConfigPreview } from "@/api";
import { Alert, Badge, Button, Skeleton, Stack } from "@/components/ui";
import type { OfficeRenamedFieldSummary } from "@/contracts";
import styles from "./OfficeConfigShared.module.css";
import { useTerms } from "@/lib/terms";

interface RenameWarningBodyProps {
  officeName: string;
  renamedFields: OfficeRenamedFieldSummary[];
}

export function RenameWarningModalBody({ officeName, renamedFields }: RenameWarningBodyProps) {
  return (
    <Stack direction="vertical" gap="3">
      <Alert
        variant="warning"
        title="Previous data for renamed fields will be deleted"
        description={`Renaming a field makes existing table records inconsistent. If you continue, stored values for the renamed field(s) below will be permanently cleared in ${officeName}.`}
      />
      <ul className={styles.renameDiffList}>
        {renamedFields.map((r) => (
          <li key={r.key} className={styles.renameDiffItem}>
            <Badge variant="mono">{r.key}</Badge>
            <span>
              &ldquo;{r.oldLabel}&rdquo; → <strong>&ldquo;{r.newLabel || "(empty)"}&rdquo;</strong>
            </span>
          </li>
        ))}
      </ul>
    </Stack>
  );
}

interface RenameWarningFooterProps {
  onDiscard: () => void;
  onConfirm: () => void;
}

export function RenameWarningModalFooter({ onDiscard, onConfirm }: RenameWarningFooterProps) {
  return (
    <Stack direction="horizontal" gap="2" justify="end">
      <Button variant="secondary" onClick={onDiscard}>
        Discard
      </Button>
      <Button id="oc-confirm-rename-anyway" variant="danger" onClick={onConfirm}>
        Change Field Name Anyway
      </Button>
    </Stack>
  );
}

export function ConfigPreviewModalBody({
  officeId,
  hasUnsavedChanges,
}: {
  officeId: string;
  hasUnsavedChanges: boolean;
}) {
  const terms = useTerms();
  const previewQuery = useOfficeConfigPreview(officeId);
  if (previewQuery.isLoading) return <Skeleton height="96px" />;
  if (previewQuery.isError) {
    return (
      <Alert
        variant="danger"
        title="Unable to load preview"
        description={
          isApiError(previewQuery.error)
            ? previewQuery.error.message
            : "An unexpected error occurred."
        }
        action={
          <Button size="sm" variant="secondary" onClick={() => void previewQuery.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }
  const preview = previewQuery.data;
  if (!preview) return <Skeleton height="96px" />;

  return (
    <Stack direction="vertical" gap="3">
      {hasUnsavedChanges ? (
        <Alert
          variant="warning"
          title="Local edits not saved to draft yet"
          description="Save Draft to include your newest local edits in the server preview."
        />
      ) : null}
      <Alert
        variant={preview.hasDraft ? "info" : "success"}
        title={
          preview.hasDraft
            ? `${preview.changedPages.length} section(s) have pending draft changes`
            : "No unpublished draft changes"
        }
        description={`${terms.Office} configuration version v${preview.version}.`}
      />
      {preview.changedPages.length > 0 ? (
        <div className={styles.previewMetaList}>
          {preview.changedPages.map((pid) => (
            <Badge key={pid} variant="accent">
              {pid}
            </Badge>
          ))}
        </div>
      ) : null}
    </Stack>
  );
}

export function buildRenameWarningModal(params: {
  officeName: string;
  renamedFields: OfficeRenamedFieldSummary[];
  onDiscard: () => void;
  onConfirm: () => void;
}) {
  return {
    title: "Warning: Changing Field Name Will Delete Data",
    body: (
      <RenameWarningModalBody
        officeName={params.officeName}
        renamedFields={params.renamedFields}
      />
    ),
    footer: (
      <RenameWarningModalFooter onDiscard={params.onDiscard} onConfirm={params.onConfirm} />
    ),
  };
}

export function buildConfigPreviewModal(
  officeId: string,
  hasUnsavedChanges: boolean,
  onClose: () => void
) {
  return {
    title: "Configuration Preview",
    body: <ConfigPreviewModalBody officeId={officeId} hasUnsavedChanges={hasUnsavedChanges} />,
    footer: (
      <Button variant="secondary" onClick={onClose}>
        Close
      </Button>
    ),
  };
}
