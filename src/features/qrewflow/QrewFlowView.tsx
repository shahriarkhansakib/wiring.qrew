"use client";

import {
  ArrowLeft,
  Check,
  CircleHelp,
  Download,
  FileUp,
  HelpCircle,
  Play,
  Plus,
  Redo2,
  Rocket,
  Settings2,
  ShieldCheck,
  Undo2,
  Workflow,
} from "lucide-react";
import { NodeChangeset } from "@xyflow/react";
import { Button, Modal } from "@/components/ui";
import { QrewFlowTutorialModal } from "@/features/qrewflow/components/QrewFlowTutorialModal";
import WorkflowCanvas from "@/features/qrewflow/components/WorkflowCanvas";
import WorkflowPreviewModal from "@/features/qrewflow/components/WorkflowPreviewModal";
import { WorkflowsTableView } from "@/features/qrewflow/components/WorkflowsTableView";
import { useQrewFlowWorkspace } from "@/features/qrewflow/lib/useQrewFlowWorkspace";
import styles from "./QrewFlowView.module.css";
import { useTerms } from "@/lib/terms";

interface QrewFlowViewProps {
  officeId?: string;
}

export function QrewFlowView({ officeId }: QrewFlowViewProps) {
  const terms = useTerms();
  const {
    view, setView, theme, workspace, activeWorkflow, nodes, edges,
    canUndo, canRedo, restoreCanvasHistory, notice, setNotice,
    previewOpen, setPreviewOpen, runWarningOpen, setRunWarningOpen,
    tutorialOpen, setTutorialOpen, validationIssues,
    onNodesChange, onEdgesChange, onConnect, isValidConnection,
    handleSelectionChange, beginCanvasDrag, finishCanvasDrag,
    registerAddState, addStateAtPosition, addStateAtCenterRef,
    autoLayout, deleteEdge, updateEdgeLabel, insertNodeOnEdge,
    updateNode, openWorkflow, createWorkflowFromTable, renameWorkflow,
    duplicateWorkflow, deleteWorkflow, validate, saveDraft, publish,
    exportJson, importJson, setSelection, clearSelection, selectedNode,
    handleNodeClick, handleEdgeClick, folders, workflowsQuery, formatLastUpdated,
  } = useQrewFlowWorkspace({ officeId });

  const handleImportClick = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.onchange = () => {
      void importJson(input.files?.[0]);
    };
    input.click();
  };

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <div className={styles.headerGroup}>
          {view === "editor" ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                type="button"
                onClick={() => { setView("table"); setSelection(null); }}
              >
                <ArrowLeft size={13} />
                Go Back
              </Button>
              <span className={styles.headerDivider} />
              <span className={styles.workflowTitle}>
                {activeWorkflow?.name ?? "Workflow editor"}
              </span>
              <div className={styles.historyGroup}>
                <Button variant="ghost" size="sm" iconOnly type="button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={() => restoreCanvasHistory("undo")}>
                  <Undo2 size={15} />
                </Button>
                <Button variant="ghost" size="sm" iconOnly type="button" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!canRedo} onClick={() => restoreCanvasHistory("redo")}>
                  <Redo2 size={15} />
                </Button>
              </div>
              <Button variant="primary" size="sm" type="button" disabled={!activeWorkflow} onClick={() => addStateAtCenterRef.current()}>
                <Plus size={13} />
                <span className={styles.buttonLabelDesktop}>Add state</span>
              </Button>
              <Button variant="secondary" size="sm" type="button" onClick={validate} className={styles.validateButton}>
                <ShieldCheck size={13} className={styles.validateIcon} />
                Validate
              </Button>
              <Button variant="secondary" size="sm" type="button" disabled={!activeWorkflow} onClick={saveDraft} className={styles.saveDraftButton}>
                <span className={styles.saveDraftTitle}>Save Draft</span>
                <span className={styles.saveDraftHint}>Auto-saved</span>
              </Button>
              <Button variant="secondary" size="sm" type="button" disabled={!activeWorkflow} onClick={publish} className={styles.publishButton}>
                <Rocket size={12} />
                <span className={styles.buttonLabelDesktop}>Publish</span>
              </Button>
            </>
          ) : (
            <div className={styles.brandWrap}>
              <span className={styles.brandIcon}>
                <Workflow size={16} />
              </span>
              <span className={styles.brandTitle}>Workflows</span>
            </div>
          )}
        </div>

        <div className={styles.headerActions}>
          {view === "editor" && activeWorkflow && (
            <>
              <div
                className={`${styles.statusPill} ${
                  activeWorkflow.published ? styles.pillSuccess : styles.pillWarning
                }`}
              >
                <span
                  className={`${styles.dot} ${
                    activeWorkflow.published ? styles.dotSuccess : styles.dotWarning
                  }`}
                />
                <span>
                  {activeWorkflow.published ? "Published" : "Draft"} · v{activeWorkflow.version}
                </span>
              </div>
              <div
                title={validationIssues[0] ?? "All states can reach a final state."}
                className={`${styles.validationPill} ${
                  validationIssues.length ? styles.pillDanger : styles.pillSuccess
                }`}
              >
                <span
                  className={`${styles.dot} ${
                    validationIssues.length ? styles.dotDanger : styles.dotSuccess
                  }`}
                />
                <span>{validationIssues.length ? "Warning" : "Ready"}</span>
              </div>
            </>
          )}
          <Button variant="ghost" size="sm" iconOnly type="button" title="Import workspace JSON" aria-label="Import workspace JSON" onClick={handleImportClick} className={styles.importExportButton}>
            <FileUp size={15} />
          </Button>
          <Button variant="ghost" size="sm" iconOnly type="button" title="Export workspace JSON" aria-label="Export workspace JSON" onClick={exportJson} className={styles.importExportButton}>
            <Download size={15} />
          </Button>
          {view === "editor" && (
            <>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                title="Run Graph"
                aria-label="Run Graph"
                onClick={() => {
                  if (validationIssues.length) {
                    setRunWarningOpen(true);
                    return;
                  }
                  setPreviewOpen(true);
                }}
                className={styles.runGraphButton}
              >
                <Play size={13} />
                <span>Run Graph</span>
              </Button>
              <Button variant="ghost" size="sm" iconOnly type="button" title="Workflow editor help" aria-label="Help" onClick={() => setTutorialOpen(true)}>
                <HelpCircle size={16} />
              </Button>
            </>
          )}
          {view === "table" && (
            <Button variant="primary" size="sm" type="button" onClick={createWorkflowFromTable}>
              <Plus size={13} /> New workflow
            </Button>
          )}
        </div>
      </header>

      {view === "table" ? (
        <WorkflowsTableView
          workflows={workspace.workflows}
          folders={folders}
          isLoading={workflowsQuery.isPending}
          errorMessage={workflowsQuery.error ? `Could not load ${terms.office} workflows.` : null}
          onRetry={() => void workflowsQuery.refetch()}
          onOpenWorkflow={openWorkflow}
          onRenameWorkflow={renameWorkflow}
          onDuplicateWorkflow={duplicateWorkflow}
          onDeleteWorkflow={deleteWorkflow}
          formatLastUpdated={formatLastUpdated}
        />
      ) : (
        <section className={styles.workspaceGrid}>
          <div className={styles.canvasBackdrop}>
            {activeWorkflow ? (
              <WorkflowCanvas
                key={activeWorkflow.id}
                workflowId={activeWorkflow.id}
                theme={theme}
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                isValidConnection={isValidConnection}
                onNodeClick={handleNodeClick}
                onUpdateNodeData={updateNode}
                onEdgeClick={handleEdgeClick}
                onSelectionChange={handleSelectionChange}
                selectedNodeId={selectedNode?.id ?? null}
                onPaneClick={clearSelection}
                onNodeDragStart={beginCanvasDrag}
                onNodeDragStop={finishCanvasDrag}
                onAutoLayout={autoLayout}
                onAddState={addStateAtPosition}
                onRegisterAddState={registerAddState}
                onDeleteEdge={deleteEdge}
                onUpdateEdgeLabel={updateEdgeLabel}
                onDeleteNode={(id) => {
                  onNodesChange(new NodeChangeset([{ id, type: "remove" }]));
                  setSelection(null);
                }}
                onInsertNodeOnEdge={insertNodeOnEdge}
              />
            ) : (
              <div className={styles.emptyWorkspace}>
                <div className={styles.emptyIcon}>
                  <Workflow size={25} />
                </div>
                <h2 className={styles.emptyTitle}>Your workspace is ready</h2>
                <p className={styles.emptyText}>
                  Create a folder and workflow to start designing a lifecycle.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  type="button"
                  onClick={createWorkflowFromTable}
                >
                  <Plus size={13} /> Create a workflow
                </Button>
              </div>
            )}
            {notice?.kind === "error" && (
              <div className={styles.errorOverlay}>
                <div role="alert" className={styles.errorCard}>
                  <CircleHelp size={17} className={styles.errorIcon} />
                  <div className={styles.errorBody}>
                    <p>{notice.text}</p>
                    <Button
                      variant="danger-soft"
                      size="sm"
                      type="button"
                      onClick={() => setNotice(null)}
                      className={styles.errorIgnore}
                    >
                      Ignore
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {notice && notice.kind !== "error" && (
              <div
                role="status"
                className={`${styles.toast} ${
                  notice.kind === "success" ? styles.toastSuccess : ""
                }`}
              >
                {notice.kind === "success" ? (
                  <Check size={13} className={styles.toastIcon} />
                ) : (
                  <CircleHelp size={13} className={styles.toastIcon} />
                )}
                <span>{notice.text}</span>
              </div>
            )}
          </div>
        </section>
      )}

      {previewOpen && activeWorkflow && (
        <WorkflowPreviewModal
          key={activeWorkflow.id}
          workflowName={activeWorkflow.name}
          nodes={nodes}
          edges={edges}
          onClose={() => setPreviewOpen(false)}
        />
      )}

      <Modal
        open={runWarningOpen}
        onClose={() => setRunWarningOpen(false)}
        title="This graph is incomplete"
        description="You can’t run the graph until its validation warnings are fixed."
        size="sm"
        footer={
          <Button
            variant="primary"
            size="sm"
            type="button"
            onClick={() => setRunWarningOpen(false)}
          >
            Close
          </Button>
        }
      >
        {validationIssues[0] && (
          <p className={styles.runWarningIssue}>
            {validationIssues[0]}
            {validationIssues.length > 1 &&
              ` (+${validationIssues.length - 1} more warning${
                validationIssues.length === 2 ? "" : "s"
              })`}
          </p>
        )}
      </Modal>

      <QrewFlowTutorialModal open={tutorialOpen} onClose={() => setTutorialOpen(false)} />

      <footer className={styles.footer}>
        <div className={styles.footerGroup}>
          <span className={styles.footerStatus}>
            <span className={`${styles.dot} ${styles.dotSuccess}`} /> All systems operational
          </span>
          <span className={styles.footerMeta}>·</span>
          {view === "editor" ? (
            <>
              <span className={styles.footerMeta}>{nodes.length} states</span>
              <span className={styles.footerMeta}>·</span>
              <span className={styles.footerMeta}>{edges.length} transitions</span>
            </>
          ) : (
            <span className={styles.footerMeta}>{workspace.workflows.length} workflows</span>
          )}
        </div>
        <div className={styles.footerGroup}>
          <span className={styles.footerMeta}>Workflow schema v1</span>
          <Button variant="ghost" size="sm" type="button" className={styles.footerAction}>
            <Settings2 size={11} /> Settings
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => setTutorialOpen(true)}
            className={styles.footerAction}
          >
            <CircleHelp size={11} /> Help
          </Button>
        </div>
      </footer>
    </div>
  );
}
