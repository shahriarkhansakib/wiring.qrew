"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOfficeWorkflows } from "@/api";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useAppShell } from "@/components/shell/AppShell";
import { dtoToWorkspace } from "@/features/qrewflow/lib/mappers";
import {
  EMPTY_EDGES,
  EMPTY_NODES,
  LEGACY_STORAGE_KEY,
  STORAGE_KEY,
  cloneWorkflowFile,
  createId,
  formatLastUpdated,
  newWorkflow,
} from "@/features/qrewflow/lib/qrewflow-workspace-helpers";
import { useQrewFlowCanvasGraph } from "@/features/qrewflow/lib/useQrewFlowCanvasGraph";
import { useQrewFlowCanvasHistory } from "@/features/qrewflow/lib/useQrewFlowCanvasHistory";
import {
  deserializeWorkspace,
  initialWorkspace,
  serializeWorkspace,
  validateWorkflow,
} from "@/features/qrewflow/lib/workflow";
import { SEED_IDS } from "@/lib/seed-ids";
import type { StateFlowNode, WorkflowFile, WorkflowWorkspace } from "@/features/qrewflow/types/workflow";

export function useQrewFlowWorkspace({ officeId = SEED_IDS.office.chittagong }: { officeId?: string }) {
  const { theme: qrewTheme } = useQrewTheme();
  const { setStudioMode } = useAppShell();
  const theme: "light" | "dark" = qrewTheme.resolvedMode === "dark" ? "dark" : "light";
  const workflowsQuery = useOfficeWorkflows(officeId);

  const [draftWorkspace, setDraftWorkspace] = useState<WorkflowWorkspace | null>(null);
  const workspace = useMemo(
    () => draftWorkspace ?? (workflowsQuery.data ? dtoToWorkspace(workflowsQuery.data) : initialWorkspace),
    [draftWorkspace, workflowsQuery.data],
  );
  const setWorkspace = useCallback(
    (updater: WorkflowWorkspace | ((prev: WorkflowWorkspace) => WorkflowWorkspace)) => {
      setDraftWorkspace((prev) => {
        const base = prev ?? (workflowsQuery.data ? dtoToWorkspace(workflowsQuery.data) : initialWorkspace);
        return typeof updater === "function" ? updater(base) : updater;
      });
    },
    [workflowsQuery.data],
  );
  const [selectedWorkflowId, setSelectedWorkflowId] = useState("");
  const activeWorkflowId = useMemo(
    () =>
      workspace.workflows.some((w) => w.id === selectedWorkflowId)
        ? selectedWorkflowId
        : (workspace.workflows[0]?.id ?? ""),
    [selectedWorkflowId, workspace.workflows],
  );
  const setActiveWorkflowId = setSelectedWorkflowId;
  const [view, setView] = useState<"table" | "editor">("table");
  const [selection, setSelection] = useState<string | null>(null);
  const hydrated = !workflowsQuery.isPending;
  const [notice, setNotice] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [runWarningOpen, setRunWarningOpen] = useState(false);
  const addStateAtCenterRef = useRef<() => void>(() => {});

  useEffect(() => {
    setStudioMode(true);
    return () => {
      setStudioMode(false);
    };
  }, [setStudioMode]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeWorkspace(workspace)));
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch (error) {
        console.error("Could not save the workflow workspace to browser storage.", error);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [hydrated, workspace]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const activeWorkflow = workspace.workflows.find((workflow) => workflow.id === activeWorkflowId) ?? workspace.workflows[0];
  const folders = workspace.folders;
  const nodes = activeWorkflow?.nodes ?? EMPTY_NODES;
  const edges = activeWorkflow?.edges ?? EMPTY_EDGES;
  const selectedNode = selection ? nodes.find((node) => node.id === selection) ?? null : null;
  const validationIssues = useMemo(
    () => (activeWorkflow ? validateWorkflow(nodes, edges) : []),
    [activeWorkflow, edges, nodes],
  );

  const updateActiveWorkflow = useCallback((updater: (workflow: WorkflowFile) => WorkflowFile, markUpdated = true) => {
    setWorkspace((current) => ({
      ...current,
      workflows: current.workflows.map((workflow) =>
        workflow.id === activeWorkflowId
          ? {
              ...updater(workflow),
              updatedAt: markUpdated ? new Date().toISOString() : workflow.updatedAt,
            }
          : workflow,
      ),
    }));
  }, [activeWorkflowId, setWorkspace]);

  const clearSelection = useCallback(() => setSelection(null), []);
  const history = useQrewFlowCanvasHistory({
    activeWorkflowId,
    nodes,
    edges,
    updateActiveWorkflow,
    clearSelection,
  });

  const graph = useQrewFlowCanvasGraph({
    activeWorkflow,
    nodes,
    edges,
    pushCanvasHistory: history.pushCanvasHistory,
    updateActiveWorkflow,
    setSelection,
    setNotice,
  });

  const handleSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: StateFlowNode[] }) => {
      setSelection(selectedNodes[0]?.id ?? null);
    },
    [],
  );
  const handleNodeClick = useCallback((node: StateFlowNode) => setSelection(node.id), []);
  const handleEdgeClick = useCallback(() => setSelection(null), []);
  const registerAddState = useCallback((addState: () => void) => {
    addStateAtCenterRef.current = addState;
  }, []);

  const createWorkflow = (name: string, requestedFolderId?: string) => {
    const folderId = requestedFolderId ?? folders[0]?.id ?? createId("folder");
    const needsFolder = !folders.some((folder) => folder.id === folderId);
    const workflow = newWorkflow(createId("workflow"), name, folderId);
    setWorkspace((current) => ({
      ...current,
      folders: needsFolder
        ? [...current.folders, { id: folderId, name: "My Workflows", parentId: null }]
        : current.folders,
      workflows: [...current.workflows, workflow],
    }));
    setActiveWorkflowId(workflow.id);
    setSelection(null);
    setView("editor");
    setNotice({ kind: "success", text: `Workflow “${name}” created.` });
  };

  const createWorkflowFromTable = () => {
    const name = window.prompt("New workflow name", "Untitled workflow")?.trim();
    if (name) createWorkflow(name);
  };

  const openWorkflow = (id: string) => {
    setActiveWorkflowId(id);
    setSelection(null);
    setView("editor");
  };

  const renameWorkflow = (id: string, name: string) => {
    setWorkspace((current) => ({
      ...current,
      workflows: current.workflows.map((workflow) =>
        workflow.id === id ? { ...workflow, name, published: false, updatedAt: new Date().toISOString() } : workflow,
      ),
    }));
  };

  const duplicateWorkflow = (id: string) => {
    const original = workspace.workflows.find((workflow) => workflow.id === id);
    if (!original) return;
    const clone = cloneWorkflowFile(original);
    setWorkspace((current) => ({ ...current, workflows: [...current.workflows, clone] }));
    setActiveWorkflowId(clone.id);
    setSelection(null);
    setNotice({ kind: "success", text: "Workflow duplicated." });
  };

  const deleteWorkflow = (id: string) => {
    const workflow = workspace.workflows.find((item) => item.id === id);
    if (!workflow || !window.confirm(`Delete “${workflow.name}” and all of its states and transitions?`)) return;
    const remaining = workspace.workflows.filter((item) => item.id !== id);
    history.historyRef.current.delete(id);
    setWorkspace((current) => ({ ...current, workflows: remaining }));
    if (activeWorkflowId === id) {
      setActiveWorkflowId(remaining[0]?.id ?? "");
      setSelection(null);
    }
    setNotice({ kind: "info", text: `Workflow “${workflow.name}” deleted.` });
  };

  const saveDraft = () => {
    if (!activeWorkflow) return;
    updateActiveWorkflow((workflow) => ({ ...workflow, published: false }));
    setNotice({ kind: "success", text: "Draft saved to this browser." });
  };

  const validate = () => {
    if (!activeWorkflow) {
      setNotice({ kind: "error", text: "Create or import a workflow before validating." });
      return;
    }
    const issues = validateWorkflow(nodes, edges);
    if (issues.length) {
      setNotice({ kind: "error", text: `Graph needs attention: ${issues[0]}` });
    } else {
      setNotice({ kind: "success", text: "Graph is valid — all states are reachable and a final state is defined." });
    }
  };

  const publish = () => {
    if (!activeWorkflow) return;
    const issues = validateWorkflow(nodes, edges);
    if (issues.length) {
      setNotice({ kind: "error", text: `Cannot publish yet: ${issues[0]}` });
      return;
    }
    updateActiveWorkflow((workflow) => ({ ...workflow, published: true }));
    setNotice({ kind: "success", text: `“${activeWorkflow.name}” published as v${activeWorkflow.version}.` });
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(serializeWorkspace(workspace), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "workflows-workspace.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice({ kind: "success", text: "Workspace JSON exported." });
  };

  const importJson = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = deserializeWorkspace(JSON.parse(await file.text()));
      if (!parsed.workflows.length) throw new Error("The imported workspace does not contain any workflows.");
      history.historyRef.current.clear();
      setWorkspace(parsed);
      setActiveWorkflowId(parsed.workflows[0].id);
      setSelection(null);
      setNotice({ kind: "success", text: `Imported ${parsed.workflows.length} workflow file(s).` });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The workflow file could not be imported.";
      setNotice({ kind: "error", text: message });
    }
  };

  return {
    view, setView, theme, workspace, activeWorkflow, nodes, edges,
    canUndo: history.canUndo, canRedo: history.canRedo,
    restoreCanvasHistory: history.restoreCanvasHistory, notice, setNotice,
    previewOpen, setPreviewOpen, runWarningOpen, setRunWarningOpen,
    tutorialOpen, setTutorialOpen, validationIssues,
    handleSelectionChange, beginCanvasDrag: history.beginCanvasDrag,
    finishCanvasDrag: history.finishCanvasDrag, registerAddState, addStateAtCenterRef,
    ...graph,
    openWorkflow, createWorkflowFromTable, renameWorkflow, duplicateWorkflow, deleteWorkflow,
    validate, saveDraft, publish, exportJson, importJson,
    setSelection, clearSelection, selectedNode,
    handleNodeClick, handleEdgeClick, folders, workflowsQuery, formatLastUpdated,
  };
}
