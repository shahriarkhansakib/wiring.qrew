"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  isApiError,
  useCommerceCustomers,
  useCommerceFieldDefinitions,
  useOpsFiles,
  useOpsFileWorkflow,
} from "@/api";
import { Can, useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
  PageHeader,
  QrewIcon,
  SegmentedPills,
  Select,
  Skeleton,
  Stack,
  type DataTableColumn,
} from "@/components/ui";
import type { FileDto, FileLifecycleFilter } from "@/contracts";
import { routes } from "@/lib/routes";
import { useEffectiveLabels, useTerms } from "@/lib/terms";
import { CustomFieldsUnavailable } from "../ecommerce/CustomFieldsUnavailable";
import { MoveFileStageModal } from "./MoveFileStageModal";
import { OfficeFileFormModal } from "./OfficeFileFormModal";
import styles from "./OfficeFiles.module.css";
import { getFileLifecycleBadge } from "./ops-files-helpers";

interface OfficeFilesViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
}

export function OfficeFilesView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
}: OfficeFilesViewProps) {
  const t = useTerms();
  const { moduleLabels } = useEffectiveLabels();
  const filesNav = moduleLabels?.ops_files?.nav ?? "Files";
  const fileSingular = moduleLabels?.ops_files?.singular ?? "File";
  const filePlural = moduleLabels?.ops_files?.plural ?? "Files";
  const clientSingular = moduleLabels?.clients?.singular ?? "Client";

  const scope = { type: "office" as const, tenantId, officeId };
  const canReadClients = useCan("office.client.read", scope).allowed;
  const canUpdate = useCan("office.ops.file.update", scope).allowed;
  const canAdvanceStage = useCan("office.ops.file.advance_stage", scope).allowed;

  const [lifecycle, setLifecycle] = useState<FileLifecycleFilter>("open");
  const [stageId, setStageId] = useState("");
  const [clientId, setClientId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<FileDto | null>(null);
  const [movingFile, setMovingFile] = useState<FileDto | null>(null);

  const filesQuery = useOpsFiles(tenantId, officeId, {
    page,
    pageSize: 20,
    lifecycle,
    ...(stageId ? { stageId } : {}),
    ...(clientId ? { clientId } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const workflowQuery = useOpsFileWorkflow(tenantId, officeId);
  const customersQuery = useCommerceCustomers(
    canReadClients ? tenantId : "",
    canReadClients ? officeId : "",
    { status: "active", pageSize: 100 }
  );
  const fieldsQuery = useCommerceFieldDefinitions(tenantId, officeId, "file");

  const activeStages = useMemo(
    () =>
      (workflowQuery.data?.stages ?? [])
        .filter((s) => s.retiredAt === null)
        .slice()
        .sort((a, b) => a.position - b.position),
    [workflowQuery.data]
  );

  const stageColorById = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const s of activeStages) map.set(s.id, s.color);
    return map;
  }, [activeStages]);

  const files = filesQuery.data?.items ?? [];
  const meta = filesQuery.data?.meta ?? { page: 1, pageSize: 20, totalItems: 0, totalPages: 0 };

  const columns: DataTableColumn<FileDto>[] = [
    {
      key: "displayNumber",
      header: "Number",
      render: (row) => (
        <Link
          href={routes.officeFile(tenantSlug, officeSlug, row.id)}
          className={`${styles.mono} ${styles.fileLink}`}
        >
          {row.displayNumber}
        </Link>
      ),
    },
    {
      key: "title",
      header: "Title",
      render: (row) => (
        <Link href={routes.officeFile(tenantSlug, officeSlug, row.id)} className={styles.fileLink}>
          {row.title}
        </Link>
      ),
    },
    {
      key: "clientName",
      header: clientSingular,
      render: (row) => row.clientName ?? "—",
    },
    {
      key: "stageName",
      header: "Stage",
      render: (row) => {
        const color = stageColorById.get(row.stageId) ?? null;
        return (
          <span className={styles.stagePill}>
            <span
              className={styles.stageDot}
              style={{ "--local-stage-color": color ?? "var(--accent-default)" }}
            />
            {row.stageName}
          </span>
        );
      },
    },
    {
      key: "lifecycle",
      header: "Status",
      render: (row) => {
        const badge = getFileLifecycleBadge(row);
        return <Badge variant={badge.variant}>{badge.label}</Badge>;
      },
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => {
        const isOpen = row.lifecycle === "open" && row.archivedAt === null;
        return (
          <div className={styles.rowActions}>
            <Link href={routes.officeFile(tenantSlug, officeSlug, row.id)}>
              <Button variant="ghost" size="sm">
                Open
              </Button>
            </Link>
            {isOpen && canAdvanceStage && workflowQuery.data ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setMovingFile(row)}
              >
                Move Stage
              </Button>
            ) : null}
            {isOpen && canUpdate ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Edit ${row.title}`}
                onClick={() => {
                  setEditingFile(row);
                  setFormOpen(true);
                }}
              >
                <QrewIcon name="edit" size={15} />
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  const header = (
    <PageHeader
      title={filesNav}
      description={`Track operational ${filePlural.toLowerCase()}, stages, and linked records in this ${t.office}.`}
      actions={
        <Can permission="office.ops.file.create" scope={scope}>
          <Button
            variant="primary"
            onClick={() => {
              setEditingFile(null);
              setFormOpen(true);
            }}
          >
            <QrewIcon name="plus" size={15} />
            <span>New {fileSingular}</span>
          </Button>
        </Can>
      }
    />
  );

  if (filesQuery.isError) {
    const err = filesQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <div className={styles.page}>
        {header}
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access restricted" : `Unable to load ${filePlural.toLowerCase()}`}
          description={isApiError(err) ? err.message : "An unexpected error occurred."}
          action={
            isForbidden ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void filesQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}

      {fieldsQuery.isError ? (
        <CustomFieldsUnavailable onRetry={() => void fieldsQuery.refetch()} />
      ) : null}

      <div className={styles.toolbar}>
        <SegmentedPills
          ariaLabel="Filter by lifecycle"
          activeId={lifecycle}
          onChange={(val) => {
            setLifecycle(val as FileLifecycleFilter);
            setPage(1);
          }}
          options={[
            { id: "open", label: "Open" },
            { id: "completed", label: "Completed" },
            { id: "cancelled", label: "Cancelled" },
            { id: "archived", label: "Archived" },
          ]}
        />

        <div className={styles.filters}>
          <div className={styles.searchField}>
            <Input
              aria-label={`Search ${filePlural.toLowerCase()}`}
              placeholder={`Search number, title, or ${clientSingular.toLowerCase()}`}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className={styles.filterSelect}>
            <Select
              aria-label="Filter by stage"
              value={stageId}
              onChange={(e) => {
                setStageId(e.target.value);
                setPage(1);
              }}
              options={[
                { value: "", label: "All stages" },
                ...activeStages.map((s) => ({ value: s.id, label: s.name })),
              ]}
            />
          </div>

          {canReadClients ? (
            <div className={styles.filterSelect}>
              <Select
                aria-label={`Filter by ${clientSingular.toLowerCase()}`}
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setPage(1);
                }}
                options={[
                  { value: "", label: `All ${clientSingular.toLowerCase()}s` },
                  ...(customersQuery.data?.items ?? []).map((c) => ({
                    value: c.id,
                    label: c.name,
                  })),
                ]}
              />
            </div>
          ) : null}
        </div>
      </div>

      {filesQuery.isLoading ? (
        <Stack direction="vertical" gap="3" role="status" aria-live="polite" aria-busy="true">
          <Skeleton height="48px" />
          <Skeleton height="180px" />
        </Stack>
      ) : (
        <DataTable
          columns={columns}
          rows={files}
          rowKey={(row) => row.id}
          emptyTitle={`No ${lifecycle} ${filePlural.toLowerCase()}`}
          emptyDescription={
            lifecycle === "open"
              ? `Create a ${fileSingular.toLowerCase()} to start tracking work across stages.`
              : `No ${filePlural.toLowerCase()} match the selected filters.`
          }
        />
      )}

      {meta.totalPages > 1 ? (
        <Stack direction="horizontal" justify="between" align="center">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.totalItems} {filePlural.toLowerCase()})
          </span>
          <Stack direction="horizontal" gap="2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            >
              Next
            </Button>
          </Stack>
        </Stack>
      ) : null}

      {formOpen ? (
        <OfficeFileFormModal
          key={editingFile?.id ?? "new"}
          open
          tenantId={tenantId}
          officeId={officeId}
          file={editingFile}
          stages={activeStages}
          onClose={() => {
            setFormOpen(false);
            setEditingFile(null);
          }}
        />
      ) : null}

      {movingFile && workflowQuery.data ? (
        <MoveFileStageModal
          key={`${movingFile.id}_${movingFile.stageId}`}
          open
          tenantId={tenantId}
          officeId={officeId}
          file={movingFile}
          workflow={workflowQuery.data}
          onClose={() => setMovingFile(null)}
        />
      ) : null}
    </div>
  );
}
