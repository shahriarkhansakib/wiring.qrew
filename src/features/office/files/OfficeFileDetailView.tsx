"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  isApiError,
  useArchiveOpsFile,
  useCancelOpsFile,
  useCommerceFieldDefinitions,
  useCompleteOpsFile,
  useOpsFile,
  useOpsFileHistory,
  useOpsFileWorkflow,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { FileInvoicesSection } from "@/features/office-invoices";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  PageHeader,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
} from "@/components/ui";
import { routes } from "@/lib/routes";
import { useEffectiveLabels } from "@/lib/terms";
import { CustomFieldsUnavailable } from "../ecommerce/CustomFieldsUnavailable";
import { MoveFileStageModal } from "./MoveFileStageModal";
import { OfficeFileFormModal } from "./OfficeFileFormModal";
import { OfficeFileLinkedRecords } from "./OfficeFileLinkedRecords";
import styles from "./OfficeFiles.module.css";
import {
  getFileLifecycleBadge,
  getRequiredFieldKeysForStage,
  isOpsFieldFilled,
} from "./ops-files-helpers";

interface OfficeFileDetailViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly fileId: string;
}

function formatCustomFieldValue(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "—";
  return String(value);
}

export function OfficeFileDetailView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  fileId,
}: OfficeFileDetailViewProps) {
  const { confirmDialog, showToast } = useUiFeedback();
  const { moduleLabels } = useEffectiveLabels();
  const filesNav = moduleLabels?.ops_files?.nav ?? "Files";
  const fileSingular = moduleLabels?.ops_files?.singular ?? "File";

  const scope = { type: "office" as const, tenantId, officeId };
  const canUpdate = useCan("office.ops.file.update", scope).allowed;
  const canAdvanceStage = useCan("office.ops.file.advance_stage", scope).allowed;
  const canComplete = useCan("office.ops.file.complete", scope).allowed;
  const canCancel = useCan("office.ops.file.cancel", scope).allowed;
  const canArchive = useCan("office.ops.file.archive", scope).allowed;

  const fileQuery = useOpsFile(tenantId, officeId, fileId);
  const workflowQuery = useOpsFileWorkflow(tenantId, officeId);
  const historyQuery = useOpsFileHistory(tenantId, officeId, fileId);
  const fieldsQuery = useCommerceFieldDefinitions(tenantId, officeId, "file");

  const completeMutation = useCompleteOpsFile(tenantId, officeId);
  const cancelMutation = useCancelOpsFile(tenantId, officeId);
  const archiveMutation = useArchiveOpsFile(tenantId, officeId);

  const [editOpen, setEditOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const backHref = routes.office(tenantSlug as never, officeSlug as never, "files");
  const file = fileQuery.data;

  const stageColor = useMemo(() => {
    if (!file || !workflowQuery.data) return null;
    return workflowQuery.data.stages.find((s) => s.id === file.stageId)?.color ?? null;
  }, [file, workflowQuery.data]);

  const requiredFieldKeys = useMemo(
    () => (file ? getRequiredFieldKeysForStage(file.stageId, workflowQuery.data) : []),
    [file, workflowQuery.data]
  );

  if (fileQuery.isLoading) {
    return (
      <div className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <Link href={backHref} className={styles.backLink}>
          <QrewIcon name="chevronLeft" size={14} />
          <span>Back to {filesNav}</span>
        </Link>
        <Skeleton height="72px" />
        <Skeleton height="200px" />
      </div>
    );
  }

  if (fileQuery.isError || !file) {
    const err = fileQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <div className={styles.page}>
        <Link href={backHref} className={styles.backLink}>
          <QrewIcon name="chevronLeft" size={14} />
          <span>Back to {filesNav}</span>
        </Link>
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access restricted" : `Unable to load ${fileSingular.toLowerCase()}`}
          description={isApiError(err) ? err.message : "Record not found."}
          action={
            isForbidden ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void fileQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      </div>
    );
  }

  const isOpen = file.lifecycle === "open" && file.archivedAt === null;
  const isArchived = file.archivedAt !== null;
  const canBeArchived = !isOpen && !isArchived;
  const lifecycleBadge = getFileLifecycleBadge(file);
  const activeDefs = (fieldsQuery.data ?? [])
    .filter((d) => d.retiredAt === null)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);

  function handleComplete() {
    if (!file) return;
    confirmDialog({
      title: `Complete ${file.displayNumber}`,
      message: `Mark "${file.title}" as completed? Stage moves will be locked.`,
      confirmText: "Complete",
      onConfirm: () => {
        setActionError(null);
        void completeMutation
          .mutateAsync(file.id)
          .then(() => showToast(`${file.displayNumber} completed`, "success"))
          .catch((err) => setActionError(isApiError(err) ? err.message : "Failed to complete file."));
      },
    });
  }

  function handleCancel() {
    if (!file) return;
    confirmDialog({
      title: `Cancel ${file.displayNumber}`,
      message: `Cancel "${file.title}"? Cancelled records cannot be reopened.`,
      confirmText: "Cancel File",
      onConfirm: () => {
        setActionError(null);
        void cancelMutation
          .mutateAsync(file.id)
          .then(() => showToast(`${file.displayNumber} cancelled`, "success"))
          .catch((err) => setActionError(isApiError(err) ? err.message : "Failed to cancel file."));
      },
    });
  }

  function handleArchive() {
    if (!file) return;
    confirmDialog({
      title: `Archive ${file.displayNumber}`,
      message: `Archive "${file.title}"? Archived records are hidden from default lists and become read-only.`,
      confirmText: "Archive",
      onConfirm: () => {
        setActionError(null);
        void archiveMutation
          .mutateAsync(file.id)
          .then(() => showToast(`${file.displayNumber} archived`, "success"))
          .catch((err) => setActionError(isApiError(err) ? err.message : "Failed to archive file."));
      },
    });
  }

  return (
    <div className={styles.page}>
      <Link href={backHref} className={styles.backLink}>
        <QrewIcon name="chevronLeft" size={14} />
        <span>Back to {filesNav}</span>
      </Link>

      <PageHeader
        title={`${file.displayNumber} · ${file.title}`}
        description={file.clientName ? `Client: ${file.clientName}` : "No client linked"}
        actions={
          <Stack direction="horizontal" gap="2" wrap>
            {isOpen && canAdvanceStage && workflowQuery.data ? (
              <Button variant="primary" size="sm" onClick={() => setMoveOpen(true)}>
                Move Stage
              </Button>
            ) : null}
            {isOpen && canUpdate ? (
              <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
                Edit
              </Button>
            ) : null}
            {isOpen && canComplete ? (
              <Button
                variant="secondary"
                size="sm"
                loading={completeMutation.isPending}
                onClick={() => void handleComplete()}
              >
                Complete
              </Button>
            ) : null}
            {isOpen && canCancel ? (
              <Button
                variant="ghost"
                size="sm"
                loading={cancelMutation.isPending}
                onClick={() => void handleCancel()}
              >
                Cancel
              </Button>
            ) : null}
            {canBeArchived && canArchive ? (
              <Button
                variant="danger"
                size="sm"
                loading={archiveMutation.isPending}
                onClick={() => void handleArchive()}
              >
                Archive
              </Button>
            ) : null}
          </Stack>
        }
      />

      <div className={styles.headerMeta}>
        <span className={styles.stagePill}>
          <span
            className={styles.stageDot}
            style={{ "--local-stage-color": stageColor ?? "var(--accent-default)" }}
          />
          {file.stageName}
        </span>
        <Badge variant={lifecycleBadge.variant}>{lifecycleBadge.label}</Badge>
      </div>

      {isArchived ? (
        <Alert
          variant="info"
          title="Archived record"
          description="This record is archived and read-only."
        />
      ) : null}

      {actionError ? <Alert variant="danger" title={actionError} /> : null}

      <Section title="Details & Custom Fields">
        {fieldsQuery.isError ? (
          <CustomFieldsUnavailable onRetry={() => void fieldsQuery.refetch()} />
        ) : activeDefs.length === 0 ? (
          <EmptyState
            title="No custom fields configured"
            description="Custom fields for files can be added in module configuration."
          />
        ) : (
          <div className={styles.fieldsGrid}>
            {activeDefs.map((def) => {
              const isStageRequired = requiredFieldKeys.includes(def.key);
              const val = file.fields[def.key];
              const missing = isStageRequired && !isOpsFieldFilled(val);
              return (
                <div key={def.id} className={styles.fieldItem}>
                  <Stack direction="horizontal" justify="between" align="center" gap="2">
                    <span className={styles.fieldLabel}>{def.label}</span>
                    {isStageRequired ? (
                      <Badge variant={missing ? "warning" : "info"}>
                        {missing ? "Required" : "Stage Req"}
                      </Badge>
                    ) : null}
                  </Stack>
                  <span className={styles.fieldValue}>{formatCustomFieldValue(val)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Stage History">
        {historyQuery.isLoading ? (
          <Skeleton height="96px" />
        ) : historyQuery.isError ? (
          <Alert
            variant="warning"
            title="Unable to load stage history"
            description={isApiError(historyQuery.error) ? historyQuery.error.message : "Error"}
            action={
              <Button size="sm" variant="secondary" onClick={() => void historyQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : (historyQuery.data?.items.length ?? 0) === 0 ? (
          <EmptyState title="No history yet" description="Stage transitions will appear here." />
        ) : (
          <div className={styles.historyList}>
            {(historyQuery.data?.items ?? []).map((entry) => (
              <div key={entry.id} className={styles.historyItem}>
                <div className={styles.historyTop}>
                  <span className={styles.historyTransition}>
                    {entry.fromStageName
                      ? `${entry.fromStageName} → ${entry.toStageName}`
                      : `Opened in ${entry.toStageName}`}
                  </span>
                  <span className={styles.historyDate}>
                    {new Date(entry.movedAt).toLocaleString()}
                  </span>
                </div>
                {entry.note ? <span className={styles.historyNote}>{entry.note}</span> : null}
              </div>
            ))}
          </div>
        )}
      </Section>

      <OfficeFileLinkedRecords tenantId={tenantId} officeId={officeId} fileId={file.id} />

      <FileInvoicesSection
        tenantId={tenantId}
        officeId={officeId}
        tenantSlug={tenantSlug}
        officeSlug={officeSlug}
        file={file}
      />

      <OfficeFileFormModal
        key={editOpen ? file.id : "closed"}
        open={editOpen}
        tenantId={tenantId}
        officeId={officeId}
        file={file}
        stages={workflowQuery.data?.stages ?? []}
        onClose={() => setEditOpen(false)}
      />

      {moveOpen && workflowQuery.data ? (
        <MoveFileStageModal
          key={`${file.id}_${file.stageId}`}
          open
          tenantId={tenantId}
          officeId={officeId}
          file={file}
          workflow={workflowQuery.data}
          onClose={() => setMoveOpen(false)}
        />
      ) : null}
    </div>
  );
}
