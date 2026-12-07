"use client";

import {
  EdgeChangeset,
  NodeChangeset,
  addEdge,
  type Connection,
  type XYPosition,
} from "@xyflow/react";
import {
  ArrowLeft,
  Check,
  CircleHelp,
  Copy,
  Download,
  FileUp,
  HelpCircle,
  Pencil,
  Play,
  Plus,
  Redo2,
  Rocket,
  Settings2,
  ShieldCheck,
  Trash2,
  Undo2,
  Workflow,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useAppShell } from "@/components/shell/AppShell";
import WorkflowCanvas from "@/features/qrewflow/components/WorkflowCanvas";
import WorkflowPreviewModal from "@/features/qrewflow/components/WorkflowPreviewModal";
import {
  deserializeWorkspace,
  initialWorkspace,
  layoutWorkflow,
  serializeWorkspace,
  validateWorkflow,
} from "@/features/qrewflow/lib/workflow";
import type {
  StateFlowNode,
  StateNodeData,
  TransitionFlowEdge,
  WorkflowFile,
  WorkflowWorkspace,
} from "@/features/qrewflow/types/workflow";

const STORAGE_KEY = "qrewflow-workspace-v1";
const LEGACY_STORAGE_KEY = "orbit-workflow-workspace-v1";
const EMPTY_NODES: StateFlowNode[] = [];
const EMPTY_EDGES: TransitionFlowEdge[] = [];

type CanvasSnapshot = Pick<WorkflowFile, "nodes" | "edges">;
type CanvasHistory = { past: CanvasSnapshot[]; future: CanvasSnapshot[] };
type CanvasDragSnapshot = { workflowId: string; snapshot: CanvasSnapshot };

function createId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function formatLastUpdated(value?: string) {
  if (!value) return "Not updated";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not updated";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function snapshotCanvas(nodes: StateFlowNode[], edges: TransitionFlowEdge[]): CanvasSnapshot {
  return {
    nodes: nodes.map((node) => ({
      ...node,
      selected: false,
      position: { ...node.position },
      data: { ...node.data },
    })),
    edges: edges.map((edge) => ({
      ...edge,
      selected: false,
      data: edge.data
        ? { ...edge.data, allowedRoles: [...edge.data.allowedRoles] }
        : edge.data,
    })),
  };
}

function newWorkflow(id: string, name: string, folderId: string): WorkflowFile {
  const startId = createId("state");
  const endId = createId("state");
  return {
    id,
    folderId,
    name,
    version: "1.0",
    published: false,
    updatedAt: new Date().toISOString(),
    nodes: [
      {
        id: startId,
        type: "state",
        position: { x: 400, y: 40 },
        data: { label: "Start", key: "start", type: "initial", onEnterEvent: "" },
      },
      {
        id: endId,
        type: "state",
        position: { x: 400, y: 185 },
        data: { label: "Complete", key: "complete", type: "final", onEnterEvent: "" },
      },
    ],
    edges: [
      {
        id: createId("edge"),
        type: "transition",
        source: startId,
        target: endId,
        animated: false,
        data: {
          label: "Continue",
          triggerType: "manual",
          allowedRoles: ["tenant_owner", "office_manager", "staff"],
          event: "",
        },
      },
    ],
  };
}

export function QrewFlowView() {
  const { theme: qrewTheme } = useQrewTheme();
  const { setStudioMode } = useAppShell();
  const theme: "light" | "dark" = qrewTheme.resolvedMode === "dark" ? "dark" : "light";

  const [workspace, setWorkspace] = useState<WorkflowWorkspace>(initialWorkspace);
  const [activeWorkflowId, setActiveWorkflowId] = useState(initialWorkspace.workflows[0]?.id ?? "");
  const [view, setView] = useState<"table" | "editor">("table");
  const [selection, setSelection] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [runWarningOpen, setRunWarningOpen] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [historyAvailability, setHistoryAvailability] = useState({ canUndo: false, canRedo: false });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addStateAtCenterRef = useRef<() => void>(() => {});
  const historyRef = useRef(new Map<string, CanvasHistory>());
  const dragSnapshotRef = useRef<CanvasDragSnapshot | null>(null);

  useEffect(() => {
    setStudioMode(true);
    return () => {
      setStudioMode(false);
    };
  }, [setStudioMode]);

  useEffect(() => {
    const history = historyRef.current.get(activeWorkflowId);
    setHistoryAvailability({
      canUndo: Boolean(history?.past.length),
      canRedo: Boolean(history?.future.length),
    });
  }, [activeWorkflowId, historyRevision]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved =
          window.localStorage.getItem(STORAGE_KEY) ??
          window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (saved) {
          const parsed = deserializeWorkspace(JSON.parse(saved));
          if (parsed.workflows.length) {
            setWorkspace(parsed);
            setActiveWorkflowId(parsed.workflows[0].id);
          }
        } else {
          setWorkspace((current) => ({
            ...current,
            workflows: current.workflows.map((workflow) => ({
              ...workflow,
              updatedAt: workflow.updatedAt ?? new Date().toISOString(),
            })),
          }));
        }
      } catch (error) {
        console.error("Could not restore the saved workflow workspace.", error);
        setNotice({ kind: "error", text: "Saved workspace could not be loaded. The demo workspace is ready." });
      } finally {
        setHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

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
  const { canUndo, canRedo } = historyAvailability;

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
  }, [activeWorkflowId]);

  const recordCanvasHistory = useCallback((workflowId: string, snapshot: CanvasSnapshot) => {
    let history = historyRef.current.get(workflowId);
    if (!history) {
      history = { past: [], future: [] };
      historyRef.current.set(workflowId, history);
    }
    let changed = false;
    if (JSON.stringify(history.past.at(-1)) !== JSON.stringify(snapshot)) {
      history.past.push(snapshot);
      if (history.past.length > 100) history.past.shift();
      changed = true;
    }
    if (history.future.length) {
      history.future = [];
      changed = true;
    }
    if (changed) setHistoryRevision((revision) => revision + 1);
  }, []);

  const pushCanvasHistory = useCallback(() => {
    if (!activeWorkflowId) return;
    recordCanvasHistory(activeWorkflowId, snapshotCanvas(nodes, edges));
  }, [activeWorkflowId, edges, nodes, recordCanvasHistory]);

  const beginCanvasDrag = useCallback(() => {
    if (!activeWorkflowId) return;
    dragSnapshotRef.current = {
      workflowId: activeWorkflowId,
      snapshot: snapshotCanvas(nodes, edges),
    };
  }, [activeWorkflowId, edges, nodes]);

  const finishCanvasDrag = useCallback(() => {
    const drag = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    if (!drag || drag.workflowId !== activeWorkflowId) return;
    if (JSON.stringify(drag.snapshot) !== JSON.stringify(snapshotCanvas(nodes, edges))) {
      recordCanvasHistory(drag.workflowId, drag.snapshot);
    }
  }, [activeWorkflowId, edges, nodes, recordCanvasHistory]);

  const restoreCanvasHistory = useCallback((direction: "undo" | "redo") => {
    if (!activeWorkflowId) return;
    const history = historyRef.current.get(activeWorkflowId);
    const source = direction === "undo" ? history?.past : history?.future;
    if (!history || !source?.length) return;

    const current = snapshotCanvas(nodes, edges);
    const previous = source.pop()!;
    (direction === "undo" ? history.future : history.past).push(current);
    setHistoryRevision((revision) => revision + 1);
    updateActiveWorkflow((workflow) => ({ ...workflow, ...previous, published: false }));
    setSelection(null);
  }, [activeWorkflowId, edges, nodes, updateActiveWorkflow]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, textarea, select, [role='textbox']"))
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key !== "z") return;
      event.preventDefault();
      restoreCanvasHistory(event.shiftKey ? "redo" : "undo");
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [restoreCanvasHistory]);

  const updateNode = useCallback((id: string, data: StateNodeData) => {
    pushCanvasHistory();
    updateActiveWorkflow((workflow) => ({
      ...workflow,
      published: false,
      nodes: workflow.nodes.map((node) => (node.id === id ? { ...node, data } : node)),
    }));
  }, [pushCanvasHistory, updateActiveWorkflow]);

  const handleSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: StateFlowNode[] }) => {
      setSelection(selectedNodes[0]?.id ?? null);
    },
    [],
  );

  const handleNodeClick = useCallback((node: StateFlowNode) => {
    setSelection(node.id);
  }, []);

  const handleEdgeClick = useCallback(() => setSelection(null), []);

  const clearSelection = useCallback(() => setSelection(null), []);

  const onNodesChange = useCallback((changes: NodeChangeset<StateFlowNode>) => {
    const changeList = changes.toArray();
    const graphChanged = changeList.some(
      (change) => change.type === "add" || change.type === "remove" || change.type === "replace" || change.type === "position",
    );
    const removedIds = new Set(
      changeList.filter((change) => change.type === "remove").map((change) => change.id),
    );
    if (changeList.some((change) => change.type === "add" || change.type === "remove" || change.type === "replace")) {
      pushCanvasHistory();
    }
    if (removedIds.size) {
      const remainingNodes = changes.applyTo(nodes);
      const remainingEdges = edges.filter((edge) => !removedIds.has(edge.source) && !removedIds.has(edge.target));
      const issues = validateWorkflow(remainingNodes, remainingEdges);
      if (issues.length) {
        setNotice({ kind: "error", text: `State deleted: ${issues[0]}` });
      }
    }
    updateActiveWorkflow((workflow) => {
      const nextNodes = changes.applyTo(workflow.nodes);
      return {
        ...workflow,
        published: changeList.some((change) => change.type === "position" || change.type === "remove") ? false : workflow.published,
        nodes: nextNodes,
        edges: removedIds.size
          ? workflow.edges.filter((edge) => !removedIds.has(edge.source) && !removedIds.has(edge.target))
          : workflow.edges,
      };
    }, graphChanged);
  }, [edges, nodes, pushCanvasHistory, updateActiveWorkflow]);

  const onEdgesChange = useCallback((changes: EdgeChangeset<TransitionFlowEdge>) => {
    const changeList = changes.toArray();
    const graphChanged = changeList.some(
      (change) => change.type === "add" || change.type === "remove" || change.type === "replace",
    );
    if (changeList.some((change) => change.type === "add" || change.type === "remove" || change.type === "replace")) {
      pushCanvasHistory();
    }
    updateActiveWorkflow((workflow) => ({
      ...workflow,
      published: changeList.some((change) => change.type === "remove") ? false : workflow.published,
      edges: changes.applyTo(workflow.edges),
    }), graphChanged);
  }, [pushCanvasHistory, updateActiveWorkflow]);

  const isValidConnection = useCallback((connection: Connection | TransitionFlowEdge) => {
    if (!connection.source || !connection.target || connection.source === connection.target) return false;
    return !edges.some((edge) =>
      edge.source === connection.source &&
      edge.target === connection.target &&
      edge.sourceHandle === connection.sourceHandle &&
      edge.targetHandle === connection.targetHandle,
    );
  }, [edges]);

  const onConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target || connection.source === connection.target) {
      setNotice({ kind: "error", text: "Choose two different states to create a transition." });
      return;
    }
    const edge: TransitionFlowEdge = {
      ...connection,
      id: createId("transition"),
      type: "transition",
      animated: false,
      data: {
        label: "New action",
        triggerType: "manual",
        allowedRoles: ["tenant_owner", "office_manager", "staff"],
        event: "",
      },
    };
    const nextEdges = addEdge(edge, edges);
    if (nextEdges.length === edges.length) {
      setNotice({ kind: "error", text: "That transition already exists." });
      return;
    }
    pushCanvasHistory();
    updateActiveWorkflow((workflow) => ({
      ...workflow,
      published: false,
      edges: addEdge(edge, workflow.edges),
    }));
    setSelection(null);
  }, [edges, pushCanvasHistory, updateActiveWorkflow]);

  const addStateAtPosition = useCallback((position: XYPosition) => {
    if (!activeWorkflow) return;
    pushCanvasHistory();
    const id = createId("state");
    const nextNumber = nodes.length + 1;
    const node: StateFlowNode = {
      id,
      type: "state",
      position,
      data: { label: "New state", key: `new_state_${nextNumber}`, type: "intermediate", onEnterEvent: "" },
    };
    updateActiveWorkflow((workflow) => ({ ...workflow, published: false, nodes: [...workflow.nodes, node] }));
    setSelection(id);
  }, [activeWorkflow, nodes.length, pushCanvasHistory, updateActiveWorkflow]);

  const registerAddState = useCallback((addState: () => void) => {
    addStateAtCenterRef.current = addState;
  }, []);

  const deleteEdge = useCallback((edgeId: string) => {
    onEdgesChange(new EdgeChangeset([{ id: edgeId, type: "remove" }]));
    setSelection(null);
  }, [onEdgesChange]);

  const updateEdgeLabel = useCallback((edgeId: string, label: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    pushCanvasHistory();
    updateActiveWorkflow((workflow) => ({
      ...workflow,
      published: false,
      edges: workflow.edges.map((edge) =>
        edge.id === edgeId
          ? {
              ...edge,
              data: {
                triggerType: "manual",
                allowedRoles: ["tenant_owner", "office_manager", "staff"],
                event: "",
                ...edge.data,
                label: trimmed,
              },
            }
          : edge,
      ),
    }));
  }, [pushCanvasHistory, updateActiveWorkflow]);

  const insertNodeOnEdge = useCallback((edgeId: string) => {
    const edge = edges.find((item) => item.id === edgeId);
    const source = nodes.find((node) => node.id === edge?.source);
    const target = nodes.find((node) => node.id === edge?.target);
    if (!edge || !source || !target) return;

    pushCanvasHistory();
    const nodeId = createId("state");
    const nextNumber = nodes.length + 1;
    const node: StateFlowNode = {
      id: nodeId,
      type: "state",
      position: {
        x: (source.position.x + target.position.x) / 2,
        y: (source.position.y + target.position.y) / 2,
      },
      data: { label: "New state", key: `new_state_${nextNumber}`, type: "intermediate", onEnterEvent: "" },
    };
    updateActiveWorkflow((workflow) => ({
      ...workflow,
      published: false,
      nodes: [...workflow.nodes, node],
      edges: workflow.edges.flatMap((current) => {
        if (current.id !== edgeId) return [current];
        return [
          { ...current, target: nodeId, targetHandle: "target" },
          {
            id: createId("transition"),
            type: "transition",
            source: nodeId,
            sourceHandle: "source",
            target: current.target,
            targetHandle: current.targetHandle,
            animated: false,
            data: {
              label: "Continue",
              triggerType: current.data?.triggerType ?? "manual",
              allowedRoles: [...(current.data?.allowedRoles ?? ["tenant_owner", "office_manager", "staff"])],
              event: "",
            },
          },
        ];
      }),
    }));
    setSelection(nodeId);
  }, [edges, nodes, pushCanvasHistory, updateActiveWorkflow]);

  const autoLayout = () => {
    if (!activeWorkflow) return;
    pushCanvasHistory();
    updateActiveWorkflow((workflow) => ({
      ...workflow,
      published: false,
      nodes: layoutWorkflow(workflow.nodes, workflow.edges),
    }));
  };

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
    const workflowId = createId("workflow");
    const idMap = new Map(original.nodes.map((node) => [node.id, createId("state")]));
    const clone: WorkflowFile = {
      ...original,
      id: workflowId,
      name: `${original.name} copy`,
      version: "1.0",
      published: false,
      updatedAt: new Date().toISOString(),
      nodes: original.nodes.map((node) => ({
        ...node,
        id: idMap.get(node.id)!,
        position: { x: node.position.x + 36, y: node.position.y + 36 },
        data: { ...node.data },
      })),
      edges: original.edges.map((edge) => ({
        ...edge,
        id: createId("transition"),
        source: idMap.get(edge.source) ?? edge.source,
        target: idMap.get(edge.target) ?? edge.target,
        data: edge.data ? { ...edge.data, allowedRoles: [...edge.data.allowedRoles] } : edge.data,
      })),
    };
    setWorkspace((current) => ({ ...current, workflows: [...current.workflows, clone] }));
    setActiveWorkflowId(workflowId);
    setSelection(null);
    setNotice({ kind: "success", text: "Workflow duplicated." });
  };

  const deleteWorkflow = (id: string) => {
    const workflow = workspace.workflows.find((item) => item.id === id);
    if (!workflow || !window.confirm(`Delete “${workflow.name}” and all of its states and transitions?`)) return;
    const remaining = workspace.workflows.filter((item) => item.id !== id);
    historyRef.current.delete(id);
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
      historyRef.current.clear();
      setWorkspace(parsed);
      setActiveWorkflowId(parsed.workflows[0].id);
      setSelection(null);
      setNotice({ kind: "success", text: `Imported ${parsed.workflows.length} workflow file(s).` });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The workflow file could not be imported.";
      setNotice({ kind: "error", text: message });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div
      className="qrewflow-root flex h-full min-h-0 w-full flex-col overflow-hidden bg-slate-50 text-slate-800"
      data-qrewflow-theme={theme}
    >
      <header className="z-20 flex h-[62px] shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
        <div className="flex min-w-0 items-center gap-2">
          {view === "editor" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setView("table");
                  setSelection(null);
                }}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                <ArrowLeft size={13} />
                Go Back
              </button>
              <span className="hidden h-6 w-px bg-slate-200 sm:block" />
              <span className="max-w-[160px] truncate text-[12px] font-semibold text-slate-800 sm:max-w-[240px]">
                {activeWorkflow?.name ?? "Workflow editor"}
              </span>
              <div className="ml-1 flex items-center gap-1 border-l border-slate-200 pl-2">
                <button
                  type="button"
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                  disabled={!canUndo}
                  onClick={() => restoreCanvasHistory("undo")}
                  className="icon-button disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Undo2 size={15} />
                </button>
                <button
                  type="button"
                  title="Redo (Ctrl+Shift+Z)"
                  aria-label="Redo"
                  disabled={!canRedo}
                  onClick={() => restoreCanvasHistory("redo")}
                  className="icon-button disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Redo2 size={15} />
                </button>
              </div>
              <button
                type="button"
                disabled={!activeWorkflow}
                onClick={() => addStateAtCenterRef.current()}
                className="flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-2.5 text-[10px] font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus size={13} />
                <span className="hidden sm:inline">Add state</span>
              </button>
              <button
                type="button"
                onClick={validate}
                className="hidden h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-[10px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 md:flex"
              >
                <ShieldCheck size={13} className="text-slate-400" />
                Validate
              </button>
              <button
                type="button"
                disabled={!activeWorkflow}
                onClick={saveDraft}
                className="hidden h-9 flex-col items-start justify-center rounded-md border border-slate-200 bg-white px-2.5 text-left transition hover:border-slate-300 hover:bg-slate-50 md:flex"
              >
                <span className="text-[10px] font-semibold text-slate-600">Save Draft</span>
                <span className="text-[8px] leading-3 text-slate-400">All changes are saved automatically</span>
              </button>
              <button
                type="button"
                disabled={!activeWorkflow}
                onClick={publish}
                className="flex h-8 items-center gap-1.5 rounded-md bg-slate-900 px-2.5 text-[10px] font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Rocket size={12} />
                <span className="hidden sm:inline">Publish</span>
              </button>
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
          <button type="button" title="Import workspace JSON" onClick={() => fileInputRef.current?.click()} className="icon-button hidden sm:flex">
            <FileUp size={15} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => void importJson(event.target.files?.[0])}
          />
          <button type="button" title="Export workspace JSON" onClick={exportJson} className="icon-button hidden sm:flex">
            <Download size={15} />
          </button>
          {view === "editor" && (
            <>
              <button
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
              </button>
              <button type="button" title="Workflow editor help" aria-label="Help" onClick={() => setTutorialOpen(true)} className="icon-button">
                <HelpCircle size={16} />
              </button>
            </>
          )}
          {view === "table" && (
            <button
              type="button"
              onClick={createWorkflowFromTable}
              className="flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-[10px] font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Plus size={13} /> New workflow
            </button>
          )}
        </div>
      </header>

      {view === "table" ? (
        <section className="min-h-0 flex-1 overflow-y-auto bg-[var(--bg-canvas)] px-5 py-8">
          <div className="mx-auto max-w-6xl">
            <div className="mb-6">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">Workflows</h1>
                <p className="mt-1 text-[12px] text-[var(--text-muted)]">Manage lifecycle workflows and open a graph to edit it.</p>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      <th scope="col" className="px-5 py-3">Workflow</th>
                      <th scope="col" className="px-4 py-3">Status</th>
                      <th scope="col" className="px-4 py-3">Last updated</th>
                      <th scope="col" className="px-4 py-3">States</th>
                      <th scope="col" className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {workspace.workflows.map((workflow) => (
                      <tr
                        key={workflow.id}
                        tabIndex={0}
                        aria-label={`Open ${workflow.name}`}
                        onClick={() => openWorkflow(workflow.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openWorkflow(workflow.id);
                          }
                        }}
                        className="group cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] focus:bg-[var(--bg-surface-hover)] focus:outline-none"
                      >
                        <th scope="row" className="px-5 py-4 text-left">
                          <span className="block text-[12px] font-semibold text-[var(--text-primary)]">{workflow.name}</span>
                          <span className="mt-1 block text-[10px] text-[var(--text-muted)]">
                            {folders.find((folder) => folder.id === workflow.folderId)?.name ?? "Workspace"}
                          </span>
                        </th>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${workflow.published ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${workflow.published ? "bg-emerald-500" : "bg-amber-500"}`} />
                            {workflow.published ? "Published" : "Draft"}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-[11px] text-[var(--text-muted)]">{formatLastUpdated(workflow.updatedAt)}</td>
                        <td className="px-4 py-4 text-[11px] text-[var(--text-muted)]">{workflow.nodes.length}</td>
                        <td className="px-4 py-4">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              title="Rename workflow"
                              aria-label={`Rename ${workflow.name}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                const name = window.prompt("Rename workflow", workflow.name)?.trim();
                                if (name) renameWorkflow(workflow.id, name);
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              title="Duplicate workflow"
                              aria-label={`Duplicate ${workflow.name}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                duplicateWorkflow(workflow.id);
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                            >
                              <Copy size={14} />
                            </button>
                            <button
                              type="button"
                              title="Delete workflow"
                              aria-label={`Delete ${workflow.name}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                deleteWorkflow(workflow.id);
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] transition hover:bg-[var(--bg-surface-hover)] hover:text-rose-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {workspace.workflows.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-5 py-14 text-center">
                          <Workflow size={24} className="mx-auto text-slate-300" />
                          <p className="mt-3 text-[12px] font-semibold text-slate-600">No workflows yet</p>
                          <p className="mt-1 text-[10px] text-slate-400">Create a workflow to start designing a lifecycle.</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="grid min-h-0 flex-1 grid-cols-1">
          <div className="relative min-h-0 min-w-0 bg-[#f7f8fb]">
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
                <button
                  type="button"
                  onClick={createWorkflowFromTable}
                  className="mt-4 flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-[10px] font-semibold text-white hover:bg-blue-700"
                >
                  <Plus size={13} /> Create a workflow
                </button>
              </div>
            )}
            {notice?.kind === "error" && (
              <div className="pointer-events-none absolute inset-0 z-40 grid place-items-center p-4">
                <div role="alert" className="pointer-events-auto flex max-w-md items-start gap-3 rounded-xl border border-rose-200 bg-white px-5 py-4 text-[12px] leading-5 text-rose-800 shadow-2xl">
                  <CircleHelp size={17} className="mt-0.5 shrink-0 text-rose-500" />
                  <div className="min-w-0 flex-1">
                    <p>{notice.text}</p>
                    <button
                      type="button"
                      onClick={() => setNotice(null)}
                      className="mt-3 rounded-md border border-rose-200 px-3 py-1.5 text-[10px] font-semibold text-rose-700 transition hover:bg-rose-50"
                    >
                      Ignore
                    </button>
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
              <button
                type="button"
                autoFocus
                onClick={() => setRunWarningOpen(false)}
                className="rounded-md bg-amber-600 px-4 py-2 text-[11px] font-semibold text-white transition hover:bg-amber-700"
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      {tutorialOpen && (
        <div
          className="fixed inset-0 z-[1250] grid place-items-center bg-slate-950/30 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTutorialOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="workflow-help-title"
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 text-slate-700 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><HelpCircle size={18} /></span>
              <div>
                <h2 id="workflow-help-title" className="text-[15px] font-bold text-slate-900">Workflow editor guide</h2>
                <p className="mt-1 text-[11px] text-slate-500">A quick guide to building and validating a workflow.</p>
              </div>
            </div>
            <ol className="mt-5 space-y-3 text-[11px] leading-5">
              <li><strong>1. Add and manage states.</strong> Use <b>Add state</b> to place a state at the center of the canvas. Right-click a state to rename it, change its type, or delete it.</li>
              <li><strong>2. Connect states.</strong> Drag from a source handle to a target handle, or click a source handle then a target handle. Hover a transition to delete it or insert a state between its endpoints.</li>
              <li><strong>3. Manage transitions.</strong> Select a transition and press <kbd className="rounded border border-slate-200 px-1">Delete</kbd> or <kbd className="rounded border border-slate-200 px-1">Backspace</kbd> to remove it.</li>
              <li><strong>4. Validate and publish.</strong> Choose <b>Validate</b> to find disconnected states or missing initial/final states. Resolve warnings before publishing.</li>
              <li><strong>5. Undo and redo.</strong> Use the toolbar buttons, <kbd className="rounded border border-slate-200 px-1">Ctrl+Z</kbd>, or <kbd className="rounded border border-slate-200 px-1">Ctrl+Shift+Z</kbd>.</li>
            </ol>
            <div className="mt-6 flex justify-end">
              <button type="button" onClick={() => setTutorialOpen(false)} className="rounded-md bg-blue-600 px-4 py-2 text-[10px] font-semibold text-white hover:bg-blue-700">Got it</button>
            </div>
          </section>
        </div>
      )}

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
          <button type="button" className="flex items-center gap-1 hover:text-slate-700"><Settings2 size={11} /> Settings</button>
          <button type="button" className="flex items-center gap-1 hover:text-slate-700"><CircleHelp size={11} /> Help</button>
        </div>
      </footer>
    </div>
  );
}
