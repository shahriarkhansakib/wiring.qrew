"use client";

import { Copy, Pencil } from "lucide-react";
import { Alert, Badge, Button, DataTable, type DataTableColumn } from "@/components/ui";
import type { WorkflowFile, WorkflowFolder } from "@/features/qrewflow/types/workflow";
import styles from "./WorkflowsTableView.module.css";

interface WorkflowsTableViewProps {
  workflows: WorkflowFile[];
  folders: WorkflowFolder[];
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  onOpenWorkflow: (workflowId: string) => void;
  onRenameWorkflow: (workflowId: string, name: string) => void;
  onDuplicateWorkflow: (workflowId: string) => void;
  onDeleteWorkflow: (workflowId: string) => void;
  formatLastUpdated: (updatedAt?: string) => string;
}

export function WorkflowsTableView({
  workflows,
  folders,
  isLoading,
  errorMessage,
  onRetry,
  onOpenWorkflow,
  onRenameWorkflow,
  onDuplicateWorkflow,
  onDeleteWorkflow,
  formatLastUpdated,
}: WorkflowsTableViewProps) {
  const columns: DataTableColumn<WorkflowFile>[] = [
    {
      key: "name",
      header: "Workflow",
      render: (workflow) => (
        <>
          <span className={styles.wfName}>{workflow.name}</span>
          <span className={styles.wfFolder}>
            {folders.find((folder) => folder.id === workflow.folderId)?.name ?? "Workspace"}
          </span>
        </>
      ),
    },
    {
      key: "published",
      header: "Status",
      noWrap: true,
      render: (workflow) => (
        <Badge variant={workflow.published ? "success" : "warning"} dot>
          {workflow.published ? "Published" : "Draft"}
        </Badge>
      ),
    },
    {
      key: "updatedAt",
      header: "Last updated",
      noWrap: true,
      render: (workflow) => formatLastUpdated(workflow.updatedAt),
    },
    { key: "nodes", header: "States", render: (workflow) => workflow.nodes.length },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (workflow) => (
        <div className={styles.rowActions}>
          <Button
            type="button"
            iconOnly
            variant="secondary"
            size="sm"
            title="Rename workflow"
            aria-label={`Rename ${workflow.name}`}
            onClick={(event) => {
              event.stopPropagation();
              const name = window.prompt("Rename workflow", workflow.name)?.trim();
              if (name) onRenameWorkflow(workflow.id, name);
            }}
          >
            <Pencil size={14} />
          </Button>
          <Button
            type="button"
            iconOnly
            variant="secondary"
            size="sm"
            title="Duplicate workflow"
            aria-label={`Duplicate ${workflow.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onDuplicateWorkflow(workflow.id);
            }}
          >
            <Copy size={14} />
          </Button>
          <Button
            type="button"
            iconOnly
            variant="secondary"
            size="sm"
            title="Delete workflow"
            aria-label={`Delete ${workflow.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onDeleteWorkflow(workflow.id);
            }}
            className={styles.iconDanger}
          >
            <span aria-hidden="true">×</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <section className={styles.page}>
      <div className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.title}>Workflows</h1>
          <p className={styles.subtitle}>Manage lifecycle workflows and open a graph to edit it.</p>
        </div>

        {errorMessage ? (
          <Alert
            variant="danger"
            title="Could not load workflows"
            description={errorMessage}
            action={
              <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
                Retry
              </Button>
            }
          />
        ) : (
          <DataTable
            columns={columns}
            rows={workflows}
            rowKey={(workflow) => workflow.id}
            isLoading={isLoading}
            onRowClick={(workflow) => onOpenWorkflow(workflow.id)}
            ariaLabel="Workflows"
            emptyTitle="No workflows yet"
            emptyDescription="Create a workflow to start designing a lifecycle."
          />
        )}
      </div>
    </section>
  );
}
