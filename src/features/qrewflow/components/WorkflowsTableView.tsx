"use client";

import { Copy, Pencil, Workflow } from "lucide-react";
import { Button } from "@/components/ui";
import type { WorkflowFile, WorkflowFolder } from "@/features/qrewflow/types/workflow";
import styles from "./WorkflowsTableView.module.css";
import { useTerms } from "@/lib/terms";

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
  const terms = useTerms();
  return (
    <section className={styles.page}>
      <div className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.title}>Workflows</h1>
          <p className={styles.subtitle}>Manage lifecycle workflows and open a graph to edit it.</p>
        </div>

        {isLoading ? (
          <div className={styles.stateBox} role="status">
            Loading {terms.office} workflows...
          </div>
        ) : errorMessage ? (
          <div className={styles.stateBox} role="alert">
            <p>{errorMessage}</p>
            <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : (
          <div className={styles.card}>
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr className={styles.headRow}>
                    <th scope="col" className={styles.thFirst}>Workflow</th>
                    <th scope="col" className={styles.th}>Status</th>
                    <th scope="col" className={styles.th}>Last updated</th>
                    <th scope="col" className={styles.th}>States</th>
                    <th scope="col" className={styles.thRight}>Actions</th>
                  </tr>
                </thead>
                <tbody className={styles.tbody}>
                  {workflows.map((workflow) => (
                    <tr
                      key={workflow.id}
                      tabIndex={0}
                      aria-label={`Open ${workflow.name}`}
                      onClick={() => onOpenWorkflow(workflow.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onOpenWorkflow(workflow.id);
                        }
                      }}
                      className={styles.row}
                    >
                      <th scope="row" className={styles.tdTitle}>
                        <span className={styles.wfName}>{workflow.name}</span>
                        <span className={styles.wfFolder}>
                          {folders.find((folder) => folder.id === workflow.folderId)?.name ?? "Workspace"}
                        </span>
                      </th>
                      <td className={styles.td}>
                        <span
                          className={`${styles.statusBadge} ${
                            workflow.published ? styles.statusPublished : styles.statusDraft
                          }`}
                        >
                          <span
                            className={`${styles.dot} ${
                              workflow.published ? styles.dotPublished : styles.dotDraft
                            }`}
                          />
                          {workflow.published ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className={styles.tdMeta}>{formatLastUpdated(workflow.updatedAt)}</td>
                      <td className={styles.tdMeta}>{workflow.nodes.length}</td>
                      <td className={styles.td}>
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
                      </td>
                    </tr>
                  ))}
                  {workflows.length === 0 && (
                    <tr>
                      <td colSpan={5} className={styles.emptyCell}>
                        <Workflow size={24} className={styles.emptyIcon} />
                        <p className={styles.emptyTitle}>No workflows yet</p>
                        <p className={styles.emptySubtitle}>Create a workflow to start designing a lifecycle.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
