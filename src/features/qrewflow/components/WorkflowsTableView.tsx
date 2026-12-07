"use client";

import { Copy, Pencil, Workflow } from "lucide-react";
import { Button } from "@/components/ui";
import type { WorkflowFile, WorkflowFolder } from "@/features/qrewflow/types/workflow";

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
  return (
    <section className="qrew-table-page">
      <div className="qrew-table-container">
        <div className="qrew-table-header">
          <h1 className="qrew-table-title">Workflows</h1>
          <p className="qrew-table-subtitle">Manage lifecycle workflows and open a graph to edit it.</p>
        </div>

        {isLoading ? (
          <div className="qrew-table-state" role="status">
            Loading office workflows...
          </div>
        ) : errorMessage ? (
          <div className="qrew-table-state" role="alert">
            <p>{errorMessage}</p>
            <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="qrew-table-card">
            <div className="qrew-table-scroll">
              <table className="qrew-table">
                <thead>
                  <tr className="qrew-table-head-row">
                    <th scope="col" className="qrew-th-first">Workflow</th>
                    <th scope="col" className="qrew-th">Status</th>
                    <th scope="col" className="qrew-th">Last updated</th>
                    <th scope="col" className="qrew-th">States</th>
                    <th scope="col" className="qrew-th-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="qrew-tbody">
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
                      className="qrew-tr"
                    >
                      <th scope="row" className="qrew-td-title">
                        <span className="qrew-wf-name">{workflow.name}</span>
                        <span className="qrew-wf-folder">
                          {folders.find((folder) => folder.id === workflow.folderId)?.name ?? "Workspace"}
                        </span>
                      </th>
                      <td className="qrew-td">
                        <span className={workflow.published ? "qrew-status-published" : "qrew-status-draft"}>
                          <span className={workflow.published ? "qrew-dot-published" : "qrew-dot-draft"} />
                          {workflow.published ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className="qrew-td-meta">{formatLastUpdated(workflow.updatedAt)}</td>
                      <td className="qrew-td-meta">{workflow.nodes.length}</td>
                      <td className="qrew-td">
                        <div className="qrew-row-actions">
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
                            className="qrew-icon-danger"
                          >
                            <span aria-hidden="true">×</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {workflows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="qrew-empty-cell">
                        <Workflow size={24} className="qrew-empty-icon" />
                        <p className="qrew-empty-title">No workflows yet</p>
                        <p className="qrew-empty-subtitle">Create a workflow to start designing a lifecycle.</p>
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
