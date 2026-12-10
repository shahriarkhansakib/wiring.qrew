"use client";

import {
  ArrowLeft, Check, CircleHelp, Download, FileUp, HelpCircle,
  Play, Plus, Redo2, Rocket, Settings2, ShieldCheck, Undo2, Workflow,
} from "lucide-react";
import { NodeChangeset } from "@xyflow/react";
import { Button } from "@/components/ui";
import { QrewFlowTutorialModal } from "@/features/qrewflow/components/QrewFlowTutorialModal";
import WorkflowCanvas from "@/features/qrewflow/components/WorkflowCanvas";
import WorkflowPreviewModal from "@/features/qrewflow/components/WorkflowPreviewModal";
import { WorkflowsTableView } from "@/features/qrewflow/components/WorkflowsTableView";
import { useQrewFlowWorkspace } from "@/features/qrewflow/lib/useQrewFlowWorkspace";
import styles from "./QrewFlowView.module.css";

interface QrewFlowViewProps {
  officeId?: string;
}

export function QrewFlowView({ officeId }: QrewFlowViewProps) {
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
    duplicateWorkflow, deleteWorkflow,
    validate, saveDraft, publish, exportJson, importJson,
    setSelection, clearSelection, selectedNode,
    handleNodeClick, handleEdgeClick, folders, workflowsQuery,
    formatLastUpdated,
  } = useQrewFlowWorkspace({ officeId });
  return (
    <div
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-slate-50 text-slate-800"
    >
      <header className="z-20 flex h-[62px] shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
        <div className="flex min-w-0 items-center gap-2">
          {view === "editor" ? (
            <>
              <Button variant="ghost" size="sm"
                type="button"
                onClick={() => {
                  setView("table");
                  setSelection(null);
                }}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                <ArrowLeft size={13} />
                Go Back
              </Button>
              <span className="hidden h-6 w-px bg-slate-200 sm:block" />
              <span className="max-w-[160px] truncate text-[12px] font-semibold text-slate-800 sm:max-w-[240px]">
                {activeWorkflow?.name ?? "Workflow editor"}
              </span>
              <div className="ml-1 flex items-center gap-1 border-l border-slate-200 pl-2">
                <Button variant="ghost" size="sm"
                  type="button"
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                  disabled={!canUndo}
                  onClick={() => restoreCanvasHistory("undo")}
                  className="icon-button disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Undo2 size={15} />
                </Button>
                <Button variant="ghost" size="sm"
                  type="button"
                  title="Redo (Ctrl+Shift+Z)"
                  aria-label="Redo"
                  disabled={!canRedo}
                  onClick={() => restoreCanvasHistory("redo")}
                  className="icon-button disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Redo2 size={15} />
                </Button>
              </div>
              <Button variant="ghost" size="sm"
                type="button"
                disabled={!activeWorkflow}
                onClick={() => addStateAtCenterRef.current()}
                className="flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-2.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus size={13} />
                <span className="hidden sm:inline">Add state</span>
              </Button>
              <Button variant="ghost" size="sm"
                type="button"
                onClick={validate}
                className="hidden h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[10px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 md:flex"
              >
                <ShieldCheck size={13} className="text-slate-400" />
                Validate
              </Button>
              <Button variant="ghost" size="sm"
                type="button"
                disabled={!activeWorkflow}
                onClick={saveDraft}
                className="hidden h-9 flex-col items-start justify-center rounded-md border border-slate-200 bg-white px-2.5 text-left transition hover:border-slate-300 hover:bg-slate-50 md:flex"
              >
                <span className="text-[10px] font-semibold text-slate-600">Save Draft</span>
                <span className="text-[8px] leading-3 text-slate-400">All changes are saved automatically</span>
              </Button>
              <Button variant="ghost" size="sm"
                type="button"
                disabled={!activeWorkflow}
                onClick={publish}
                className="flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-2.5 text-[10px] font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Rocket size={12} />
                <span className="hidden sm:inline">Publish</span>
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                <Workflow size={16} />
              </span>
              <span className="text-[14px] font-bold tracking-tight text-slate-800">Workflows</span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {view === "editor" && activeWorkflow && (
            <>
              <div
                className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1.5 sm:flex ${activeWorkflow.published ? "bg-emerald-50" : "bg-amber-50"}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${activeWorkflow.published ? "bg-emerald-500" : "bg-amber-500"}`} />
                <span className={`text-[10px] font-semibold ${activeWorkflow.published ? "text-emerald-700" : "text-amber-700"}`}>
                  {activeWorkflow.published ? "Published" : "Draft"} · v{activeWorkflow.version}
                </span>
              </div>
              <div
                title={validationIssues[0] ?? "All states can reach a final state."}
                className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1.5 lg:flex ${
                  validationIssues.length ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${validationIssues.length ? "bg-rose-500" : "bg-emerald-500"}`} />
                <span className="text-[10px] font-semibold">{validationIssues.length ? "Warning" : "Ready"}</span>
              </div>
            </>
          )}
          <Button variant="ghost" size="sm" type="button" title="Import workspace JSON" onClick={() => { const input = document.createElement("input"); input.type = "file"; input.accept = "application/json,.json"; input.onchange = () => void importJson(input.files?.[0]); input.click(); }} className="icon-button hidden sm:flex">
            <FileUp size={15} />
          </Button>
          
          <Button variant="ghost" size="sm" type="button" title="Export workspace JSON" onClick={exportJson} className="icon-button hidden sm:flex">
            <Download size={15} />
          </Button>
          {view === "editor" && (
            <>
              <Button variant="ghost" size="sm"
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
                className="run-graph-button flex h-8 items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 text-[10px] font-semibold text-blue-700 transition hover:bg-blue-100"
              >
                <Play size={13} />
                <span>Run Graph</span>
              </Button>
              <Button variant="ghost" size="sm" type="button" title="Workflow editor help" aria-label="Help" onClick={() => setTutorialOpen(true)} className="icon-button">
                <HelpCircle size={16} />
              </Button>
            </>
          )}
          {view === "table" && (
            <Button variant="ghost" size="sm"
              type="button"
              onClick={createWorkflowFromTable}
              className="flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-[10px] font-semibold text-white shadow-sm hover:bg-blue-700"
            >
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
          errorMessage={workflowsQuery.error ? "Could not load office workflows." : null}
          onRetry={() => void workflowsQuery.refetch()}
          onOpenWorkflow={openWorkflow}
          onRenameWorkflow={renameWorkflow}
          onDuplicateWorkflow={duplicateWorkflow}
          onDeleteWorkflow={deleteWorkflow}
          formatLastUpdated={formatLastUpdated}
        />
      ) : (
        <section className="grid min-h-0 flex-1 grid-cols-1">
          <div className={`relative min-h-0 min-w-0 ${styles.canvasBackdrop}`}>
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
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-500">
                  <Workflow size={25} />
                </div>
                <h2 className="text-sm font-semibold text-slate-700">Your workspace is ready</h2>
                <p className="mt-1 max-w-xs text-[11px] leading-5 text-slate-400">Create a folder and workflow to start designing a lifecycle.</p>
                <Button variant="ghost" size="sm"
                  type="button"
                  onClick={createWorkflowFromTable}
                  className="mt-4 flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-[10px] font-semibold text-white hover:bg-blue-700"
                >
                  <Plus size={13} /> Create a workflow
                </Button>
              </div>
            )}
            {notice?.kind === "error" && (
              <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center p-4">
                <div role="alert" className="pointer-events-auto flex max-w-md items-start gap-3 rounded-xl border border-rose-200 bg-white px-5 py-4 text-[12px] leading-5 text-rose-800 shadow-2xl">
                  <CircleHelp size={17} className="mt-0.5 shrink-0 text-rose-500" />
                  <div className="min-w-0 flex-1">
                    <p>{notice.text}</p>
                    <Button variant="ghost" size="sm"
                      type="button"
                      onClick={() => setNotice(null)}
                      className="mt-3 rounded-md border border-rose-200 px-3 py-1.5 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-50"
                    >
                      Ignore
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {notice && notice.kind !== "error" && (
              <div role="status" className={`absolute bottom-5 left-1/2 z-20 flex max-w-[90%] -translate-x-1/2 items-start gap-2 rounded-lg border px-3 py-2.5 text-[10px] leading-4 shadow-lg ${
                notice.kind === "success" ? "border-emerald-200 bg-white text-emerald-700" : "border-slate-200 bg-white text-slate-600"
              }`}>
                {notice.kind === "success" ? <Check size={13} className="mt-0.5 shrink-0" /> : <CircleHelp size={13} className="mt-0.5 shrink-0" />}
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

      {runWarningOpen && (
        <div
          className="fixed inset-0 z-[1270] grid place-items-center bg-slate-950/45 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setRunWarningOpen(false);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="run-warning-title"
            className="workflow-run-warning w-full max-w-md rounded-xl border border-amber-200 bg-white p-5 text-slate-700 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="run-warning-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <CircleHelp size={18} />
              </span>
              <div>
                <h2 id="run-warning-title" className="text-sm font-bold text-slate-900">
                  This graph is incomplete
                </h2>
                <p className="mt-1 text-[12px] leading-5 text-slate-600">
                  You can’t run the graph until its validation warnings are fixed.
                </p>
                {validationIssues[0] && (
                  <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900">
                    {validationIssues[0]}
                    {validationIssues.length > 1 && ` (+${validationIssues.length - 1} more warning${validationIssues.length === 2 ? "" : "s"})`}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <Button variant="ghost" size="sm"
                type="button"
                autoFocus
                onClick={() => setRunWarningOpen(false)}
                className="rounded-md bg-amber-600 px-4 py-2 text-[11px] font-semibold text-white transition hover:bg-amber-700"
              >
                Close
              </Button>
            </div>
          </section>
        </div>
      )}
      <QrewFlowTutorialModal open={tutorialOpen} onClose={() => setTutorialOpen(false)} />

      <footer className="flex h-[27px] shrink-0 items-center justify-between border-t border-slate-200 bg-white px-4 text-[9px] text-slate-400">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 font-medium text-emerald-600"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> All systems operational</span>
          <span className="hidden sm:inline">·</span>
          {view === "editor" ? (
            <>
              <span className="hidden sm:inline">{nodes.length} states</span>
              <span className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">{edges.length} transitions</span>
            </>
          ) : (
            <span className="hidden sm:inline">{workspace.workflows.length} workflows</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline">Workflow schema v1</span>
          <Button variant="ghost" size="sm" type="button" className="flex items-center gap-1 hover:text-slate-700"><Settings2 size={11} /> Settings</Button>
          <Button variant="ghost" size="sm" type="button" className="flex items-center gap-1 hover:text-slate-700"><CircleHelp size={11} /> Help</Button>
        </div>
      </footer>
    </div>
  );
}