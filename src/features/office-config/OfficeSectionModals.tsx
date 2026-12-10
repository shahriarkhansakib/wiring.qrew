"use client";

import React from "react";
import { Alert, Badge, Button, Skeleton, Stack } from "@/components/ui";
import type { OfficeConfigPreviewDto, OfficeRenamedFieldSummary } from "@/contracts";
import styles from "./OfficeConfigShared.module.css";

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

export function ConfigPreviewModalBody({ preview }: { preview?: OfficeConfigPreviewDto }) {
  if (!preview) return <Skeleton height="96px" />;
  return (
    <Stack direction="vertical" gap="3">
      <Alert
        variant={preview.hasDraft ? "info" : "success"}
        title={
          preview.hasDraft
            ? `${preview.changedPages.length} section(s) have pending draft changes`
            : "No unpublished draft changes"
        }
        description={`Office configuration version v${preview.version}.`}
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
  preview: OfficeConfigPreviewDto | undefined,
  onClose: () => void
) {
  return {
    title: "Configuration Preview",
    body: <ConfigPreviewModalBody preview={preview} />,
    footer: (
      <Button variant="secondary" onClick={onClose}>
        Close
      </Button>
    ),
  };
}
