"use client";

import React, { useMemo, useState } from "react";
import {
  useArchiveOfficeFile,
  useOfficeClients,
  useOfficeFiles,
  useOfficeSettings,
} from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
  SegmentedPills,
  type DataTableColumn,
} from "@/components/ui";
import type { OfficeFileDto, OfficeRecordLifecycleStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { createDefaultOfficeWorkspaceConfig } from "@/lib/office-sections-config";
import { OfficeQueryErrorAlert, extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { OfficeFileModal } from "./OfficeFileModal";

export function OfficeFilesView({ officeId }: { officeId: string }) {
  const [lifecycleStatus, setLifecycleStatus] = useState<OfficeRecordLifecycleStatus>("active");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<OfficeFileDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filesQuery = useOfficeFiles(officeId, {
    lifecycleStatus,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const settingsQuery = useOfficeSettings(officeId);
  const clientsQuery = useOfficeClients(officeId, { lifecycleStatus: "active" });
  const archiveMutation = useArchiveOfficeFile(officeId);

  const fieldConfigs = useMemo(
    () => createDefaultOfficeWorkspaceConfig(officeId).pages.files.fields,
    [officeId]
  );

  const handleToggleArchive = async (file: OfficeFileDto) => {
    setActionError(null);
    try {
      await archiveMutation.mutateAsync({
        fileId: file.id,
        body: { archived: file.lifecycleStatus !== "archived" },
      });
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Failed to update archive status.");
    }
  };

  const columns: DataTableColumn<OfficeFileDto>[] = [
    {
      key: "fileCode",
      header: "File Code",
      render: (row) => <span className={styles.mono}>{row.fileCode}</span>,
    },
    {
      key: "title",
      header: "Title",
      render: (row) => row.title,
    },
    {
      key: "clientName",
      header: "Client",
      render: (row) => row.clientName ?? "—",
    },
    {
      key: "stageLabel",
      header: "Stage",
      render: (row) => (
        <Badge variant={row.isTerminalStage ? "success" : "info"}>{row.stageLabel}</Badge>
      ),
    },
    {
      key: "totalExpensesMinor",
      header: "Total Expenses",
      align: "right",
      render: (row) => formatMoney(row.totalExpensesMinor, row.currency),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <div className={styles.actionsRow}>
          {row.lifecycleStatus === "active" ? (
            <Button
              size="sm"
              variant="secondary"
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
            loading={archiveMutation.isPending}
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
          <p className={styles.subtitle}>Manage office files, QrewFlow stages, and linked expenses.</p>
        </div>
        <Button
          variant="primary"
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
        <div className={styles.searchWrap}>
          <Input
            aria-label="Search files"
            placeholder="Search by code, title, or client..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {actionError ? <Alert variant="danger" title="Action failed" description={actionError} /> : null}

      {filesQuery.isError ? (
        <OfficeQueryErrorAlert error={filesQuery.error} onRetry={() => filesQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel="Office files"
          columns={columns}
          rows={filesQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={filesQuery.isPending}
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
