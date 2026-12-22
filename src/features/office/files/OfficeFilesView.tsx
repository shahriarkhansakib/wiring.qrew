"use client";

import React, { useMemo, useState } from "react";
import {
  useArchiveOfficeFile,
  useCommerceOfficeSettings,
  useOfficeClients,
  useOfficeConfig,
  useOfficeFiles,
  useOfficeSettings,
} from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  SegmentedPills,
  type DataTableColumn,
} from "@/components/ui";
import type { OfficeFileDto, OfficeRecordLifecycleStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";
import {
  OfficeQueryErrorAlert,
  buildConfiguredFieldColumns,
  extractApiErrors,
} from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { OfficeFileModal } from "./OfficeFileModal";
import { useTerms } from "@/lib/terms";

export function OfficeFilesView({
  officeId,
  tenantId,
}: {
  officeId: string;
  tenantId?: string;
}) {
  const terms = useTerms();
  const [lifecycleStatus, setLifecycleStatus] = useState<OfficeRecordLifecycleStatus>("active");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<OfficeFileDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingFileId, setPendingFileId] = useState<string | null>(null);

  const filesQuery = useOfficeFiles(officeId, {
    lifecycleStatus,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const configQuery = useOfficeConfig(officeId);
  const commerceSettingsQuery = useCommerceOfficeSettings(tenantId ?? "", tenantId ? officeId : "");
  const legacySettingsQuery = useOfficeSettings(tenantId ? "" : officeId);
  const settingsQuery = tenantId ? commerceSettingsQuery : legacySettingsQuery;
  const clientsQuery = useOfficeClients(officeId, { lifecycleStatus: "active" });
  const archiveMutation = useArchiveOfficeFile(officeId);

  const fieldConfigs = useMemo(
    () => (configQuery.data?.pages.files ?? []).filter((f) => !f.isSystem),
    [configQuery.data]
  );

  const handleToggleArchive = async (file: OfficeFileDto) => {
    setActionError(null);
    setPendingFileId(file.id);
    try {
      await archiveMutation.mutateAsync({
        fileId: file.id,
        body: { archived: file.lifecycleStatus !== "archived" },
      });
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Failed to update archive status.");
    } finally {
      setPendingFileId(null);
    }
  };

  const columns: DataTableColumn<OfficeFileDto>[] = [
    {
      key: "fileCode",
      header: "File Code",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.fileCode,
      sortValue: (row) => row.fileCode,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.fileCode)}</span>,
    },
    {
      key: "title",
      header: "Title",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.title,
      sortValue: (row) => row.title,
      render: (row, ctx) => ctx.highlight(row.title),
    },
    {
      key: "clientName",
      header: "Client",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.clientName ?? "",
      sortValue: (row) => row.clientName ?? "",
      render: (row, ctx) => (row.clientName ? ctx.highlight(row.clientName) : "—"),
    },
    {
      key: "stageLabel",
      header: "Stage",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.stageLabel,
      sortValue: (row) => row.stageLabel,
      render: (row) => (
        <Badge variant={row.isTerminalStage ? "success" : "info"}>{row.stageLabel}</Badge>
      ),
    },
    {
      key: "totalExpensesMinor",
      header: "Total Expenses",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoney(row.totalExpensesMinor, row.currency),
      sortValue: (row) => row.totalExpensesMinor,
      render: (row, ctx) => ctx.highlight(formatMoney(row.totalExpensesMinor, row.currency)),
    },
    ...buildConfiguredFieldColumns<OfficeFileDto>(fieldConfigs, (row) => row.fields),
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => (
        <div className={styles.actionsRow}>
          {row.lifecycleStatus === "active" ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={pendingFileId !== null}
              onClick={() => {
                setEditingFile(row);
                setModalOpen(true);
              }}
            >
              Edit
            </Button>
          ) : null}
          <Button
            size="sm"
            variant={row.lifecycleStatus === "archived" ? "secondary" : "danger-soft"}
            loading={pendingFileId === row.id}
            disabled={pendingFileId !== null}
            onClick={() => handleToggleArchive(row)}
          >
            {row.lifecycleStatus === "archived" ? "Unarchive" : "Archive"}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>Files</h1>
            {settingsQuery.data?.currency ? (
              <Badge variant="mono">{settingsQuery.data.currency}</Badge>
            ) : null}
          </div>
          <p className={styles.subtitle}>Manage {terms.office} files, QrewFlow stages, and linked expenses.</p>
        </div>
        <Button
          variant="primary"
          disabled={configQuery.isPending || configQuery.isError}
          onClick={() => {
            setEditingFile(null);
            setModalOpen(true);
          }}
        >
          New File
        </Button>
      </div>

      <div className={styles.toolbar}>
        <SegmentedPills
          activeId={lifecycleStatus}
          onChange={(val) => setLifecycleStatus(val as OfficeRecordLifecycleStatus)}
          options={[
            { id: "active", label: "Active" },
            { id: "archived", label: "Archived" },
          ]}
        />
      </div>

      {actionError ? <Alert variant="danger" title="Action failed" description={actionError} /> : null}

      {configQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} field configuration`}
          error={configQuery.error}
          onRetry={() => configQuery.refetch()}
        />
      ) : settingsQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} settings`}
          error={settingsQuery.error}
          onRetry={() => settingsQuery.refetch()}
        />
      ) : filesQuery.isError ? (
        <OfficeQueryErrorAlert error={filesQuery.error} onRetry={() => filesQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel={`${terms.Office} files`}
          enableToolbar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by code, title, or client..."
          searchAriaLabel="Search files"
          columns={columns}
          rows={filesQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={filesQuery.isPending || configQuery.isPending || settingsQuery.isPending}
          emptyTitle={`No ${lifecycleStatus} files`}
          emptyDescription="Create a file to start tracking QrewFlow stages and expenses."
        />
      )}

      {modalOpen ? (
        <OfficeFileModal
          open={modalOpen}
          officeId={officeId}
          file={editingFile}
          clients={clientsQuery.data?.items ?? []}
          fieldConfigs={fieldConfigs}
          onClose={() => setModalOpen(false)}
        />
      ) : null}
    </div>
  );
}
