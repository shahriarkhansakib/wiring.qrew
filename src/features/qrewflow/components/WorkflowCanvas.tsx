"use client";

import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
  type XYPosition,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { AlignHorizontalDistributeCenter } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  EdgeContextMenu,
  NodeContextMenu,
  type EdgeContextMenuState,
  type NodeContextMenuState,
} from "@/features/qrewflow/components/CanvasContextMenus";
import {
  CanvasInteractionContext,
  type PendingConnectionSource,
} from "@/features/qrewflow/components/CanvasInteractionContext";
import StateNode from "@/features/qrewflow/components/StateNode";
import TransitionEdge from "@/features/qrewflow/components/TransitionEdge";
import { slugify } from "@/features/qrewflow/lib/workflow";
import type { StateFlowNode, StateNodeData, StateType, TransitionFlowEdge } from "@/features/qrewflow/types/workflow";

const nodeTypes = { state: StateNode };
const edgeTypes = { transition: TransitionEdge };

interface WorkflowCanvasProps {
  workflowId: string;
  theme: "light" | "dark";
  nodes: StateFlowNode[];
  edges: TransitionFlowEdge[];
  onNodesChange: (changes: NodeChangeset<StateFlowNode>) => void;
  onEdgesChange: (changes: EdgeChangeset<TransitionFlowEdge>) => void;
  onConnect: (connection: Connection) => void;
  isValidConnection: (connection: Connection | TransitionFlowEdge) => boolean;
  onNodeClick: (node: StateFlowNode) => void;
  onUpdateNodeData: (id: string, data: StateNodeData) => void;
  onEdgeClick: (edge: TransitionFlowEdge) => void;
  onSelectionChange: (selection: { nodes: StateFlowNode[]; edges: TransitionFlowEdge[] }) => void;
  selectedNodeId: string | null;
  onPaneClick: () => void;
  onNodeDragStart: () => void;
  onNodeDragStop: () => void;
  onAutoLayout: () => void;
  onAddState: (position: XYPosition) => void;
  onRegisterAddState: (addState: () => void) => void;
  onDeleteEdge: (edgeId: string) => void;
  onUpdateEdgeLabel: (edgeId: string, label: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onInsertNodeOnEdge: (edgeId: string) => void;
}

function CanvasInner(props: WorkflowCanvasProps) {
  const { fitView, screenToFlowPosition } = useReactFlow();
  const {
    onNodeClick,
    onEdgeClick,
    onAutoLayout,
    onConnect,
    onRegisterAddState,
    onAddState,
    onPaneClick,
    onDeleteEdge,
    onUpdateEdgeLabel,
    onInsertNodeOnEdge,
    onUpdateNodeData,
  } = props;
  const [pendingSource, setPendingSource] = useState<PendingConnectionSource | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [nodeContextMenu, setNodeContextMenu] = useState<NodeContextMenuState | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [isRenamingNode, setIsRenamingNode] = useState(false);
  const [edgeContextMenu, setEdgeContextMenu] = useState<EdgeContextMenuState | null>(null);
  const [edgeRenameValue, setEdgeRenameValue] = useState("");
  const [isRenamingEdge, setIsRenamingEdge] = useState(false);
  const renderedEdges = useMemo(
    () =>
      props.edges.map((edge) => {
        const strokeColor = edge.selected ? "#4f7ff0" : props.theme === "dark" ? "#94a3b8" : "#334155";
        return {
          ...edge,
          zIndex: edge.id === hoveredEdgeId ? 1000 : edge.zIndex,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 18,
            height: 18,
            color: strokeColor,
          },
          style: {
            ...edge.style,
            stroke: strokeColor,
            strokeWidth: edge.selected ? 2.5 : 2,
          },
        };
      }),
    [hoveredEdgeId, props.edges, props.theme],
  );
  const canvasRef = useRef<HTMLDivElement>(null);
  const nodeContextMenuRef = useRef<HTMLDivElement>(null);
  const edgeContextMenuRef = useRef<HTMLDivElement>(null);
  const clearHoveredEdgeTimer = useRef<number | null>(null);

  const cancelHoveredEdgeClear = useCallback(() => {
    if (clearHoveredEdgeTimer.current !== null) {
      window.clearTimeout(clearHoveredEdgeTimer.current);
      clearHoveredEdgeTimer.current = null;
    }
  }, []);

  const onHandleClick = useCallback(
    (nodeId: string, type: "source" | "target", handleId: string) => {
      if (!pendingSource) {
        if (type === "source") setPendingSource({ nodeId, handleId });
        return;
      }

      if (type === "source") {
        setPendingSource(
          pendingSource.nodeId === nodeId && pendingSource.handleId === handleId
            ? null
            : { nodeId, handleId },
        );
        return;
      }

      if (pendingSource.nodeId !== nodeId) {
        onConnect({
          source: pendingSource.nodeId,
          sourceHandle: pendingSource.handleId,
          target: nodeId,
          targetHandle: handleId,
        });
        setPendingSource(null);
      }
    },
    [onConnect, pendingSource],
  );
  const onEdgeMouseEnter = useCallback(
    (_: React.MouseEvent, edge: TransitionFlowEdge) => {
      cancelHoveredEdgeClear();
      setHoveredEdgeId(edge.id);
    },
    [cancelHoveredEdgeClear],
  );
  const onEdgeMouseLeave = useCallback(() => {
    cancelHoveredEdgeClear();
    clearHoveredEdgeTimer.current = window.setTimeout(() => setHoveredEdgeId(null), 180);
  }, [cancelHoveredEdgeClear]);
  const onEdgeActionsMouseEnter = useCallback((edgeId: string) => {
    cancelHoveredEdgeClear();
    setHoveredEdgeId(edgeId);
  }, [cancelHoveredEdgeClear]);
  const onEdgeActionsMouseLeave = useCallback(() => {
    cancelHoveredEdgeClear();
    clearHoveredEdgeTimer.current = window.setTimeout(() => setHoveredEdgeId(null), 120);
  }, [cancelHoveredEdgeClear]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPendingSource(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!nodeContextMenu) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !nodeContextMenuRef.current?.contains(event.target)) {
        setNodeContextMenu(null);
        setIsRenamingNode(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNodeContextMenu(null);
        setIsRenamingNode(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [nodeContextMenu]);

  useEffect(() => {
    if (!edgeContextMenu) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !edgeContextMenuRef.current?.contains(event.target)) {
        setEdgeContextMenu(null);
        setIsRenamingEdge(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEdgeContextMenu(null);
        setIsRenamingEdge(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [edgeContextMenu]);

  useEffect(() => {
    onRegisterAddState(() => {
      const bounds = canvasRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const center = screenToFlowPosition({
        x: bounds.left + bounds.width / 2,
        y: bounds.top + bounds.height / 2,
      });
      onAddState({ x: center.x - 110, y: center.y - 28 });
    });
  }, [onAddState, onRegisterAddState, screenToFlowPosition]);

  useEffect(
    () => () => {
      cancelHoveredEdgeClear();
      onRegisterAddState(() => {});
    },
    [cancelHoveredEdgeClear, onRegisterAddState],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fitView({ padding: { top: 76, right: 24, bottom: 34, left: 24 } });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [fitView, props.workflowId]);

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: StateFlowNode) => {
      setNodeContextMenu(null);
      setIsRenamingNode(false);
      setEdgeContextMenu(null);
      setIsRenamingEdge(false);
      onNodeClick(node);
    },
    [onNodeClick],
  );
  const handleNodeContextMenu = useCallback(
    (event: React.MouseEvent, node: StateFlowNode) => {
      event.preventDefault();
      event.stopPropagation();
      setEdgeContextMenu(null);
      setIsRenamingEdge(false);
      setNodeContextMenu({
        nodeId: node.id,
        x: Math.max(8, Math.min(event.clientX, window.innerWidth - 240)),
        y: Math.max(8, Math.min(event.clientY, window.innerHeight - 230)),
      });
      setRenameValue(node.data.label);
      setIsRenamingNode(false);
      onNodeClick(node);
    },
    [onNodeClick],
  );
  const updateContextNodeType = useCallback(
    (type: StateType) => {
      if (!nodeContextMenu) return;
      const node = props.nodes.find((item) => item.id === nodeContextMenu.nodeId);
      if (!node) return;
      onUpdateNodeData(node.id, { ...node.data, type });
      setNodeContextMenu(null);
    },
    [nodeContextMenu, onUpdateNodeData, props.nodes],
  );
  const saveContextNodeName = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!nodeContextMenu) return;
      const node = props.nodes.find((item) => item.id === nodeContextMenu.nodeId);
      const label = renameValue.trim();
      if (!node || !label) return;
      onUpdateNodeData(node.id, {
        ...node.data,
        label,
        key: slugify(label) || node.data.key,
      });
      setNodeContextMenu(null);
      setIsRenamingNode(false);
    },
    [nodeContextMenu, onUpdateNodeData, props.nodes, renameValue],
  );
  const openEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edgeId: string) => {
      event.preventDefault();
      event.stopPropagation();
      const edge = props.edges.find((item) => item.id === edgeId);
      if (!edge) return;
      setNodeContextMenu(null);
      setIsRenamingNode(false);
      setEdgeContextMenu({
        edgeId,
        x: Math.max(8, Math.min(event.clientX, window.innerWidth - 240)),
        y: Math.max(8, Math.min(event.clientY, window.innerHeight - 190)),
      });
      setEdgeRenameValue(edge.data?.label ?? "Continue");
      setIsRenamingEdge(false);
      onEdgeClick(edge);
    },
    [onEdgeClick, props.edges],
  );
  const handleEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: TransitionFlowEdge) => {
      openEdgeContextMenu(event, edge.id);
    },
    [openEdgeContextMenu],
  );
  const saveContextEdgeName = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!edgeContextMenu) return;
      const label = edgeRenameValue.trim();
      if (!label) return;
      onUpdateEdgeLabel(edgeContextMenu.edgeId, label);
      setEdgeContextMenu(null);
      setIsRenamingEdge(false);
    },
    [edgeContextMenu, edgeRenameValue, onUpdateEdgeLabel],
  );
  const handleEdgeClick = useCallback(
    (_: React.MouseEvent, edge: TransitionFlowEdge) => {
      setNodeContextMenu(null);
      setIsRenamingNode(false);
      setEdgeContextMenu(null);
      setIsRenamingEdge(false);
      onEdgeClick(edge);
    },
    [onEdgeClick],
  );
  const handleAutoLayout = useCallback(() => {
    onAutoLayout();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        void fitView({ duration: 350, padding: 0.2 });
      });
    });
  }, [fitView, onAutoLayout]);
  const handlePaneClick = useCallback(() => {
    setPendingSource(null);
    setNodeContextMenu(null);
    setIsRenamingNode(false);
    setEdgeContextMenu(null);
    setIsRenamingEdge(false);
    onPaneClick();
  }, [onPaneClick]);

  return (
    <CanvasInteractionContext.Provider
      value={{
        pendingSource,
        selectedNodeId: props.selectedNodeId,
        hoveredEdgeId,
        onHandleClick,
        onDeleteEdge,
        onInsertNodeOnEdge,
        onEdgeActionsMouseEnter,
        onEdgeActionsMouseLeave,
        onEdgeContextMenu: openEdgeContextMenu,
      }}
    >
    <div ref={canvasRef} className="workflow-canvas relative h-full min-h-[480px] w-full">
      <div className="absolute right-5 top-5 z-10">
        <button
          type="button"
          onClick={handleAutoLayout}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-slate-600 shadow-sm transition hover:border-blue-200 hover:text-blue-700"
        >
          <AlignHorizontalDistributeCenter size={14} />
          Auto layout
        </button>
      </div>
      <ReactFlow<StateFlowNode, TransitionFlowEdge>
          nodes={props.nodes}
          edges={renderedEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={props.onNodesChange}
          onEdgesChange={props.onEdgesChange}
          onConnect={props.onConnect}
          isValidConnection={props.isValidConnection}
          onNodeClick={handleNodeClick}
          onNodeContextMenu={handleNodeContextMenu}
          onEdgeClick={handleEdgeClick}
          onEdgeContextMenu={handleEdgeContextMenu}
          onSelectionChange={props.onSelectionChange}
          onPaneClick={handlePaneClick}
          onEdgeMouseEnter={onEdgeMouseEnter}
          onEdgeMouseLeave={onEdgeMouseLeave}
          onNodeDragStart={props.onNodeDragStart}
          onNodeDragStop={props.onNodeDragStop}
          forceColorMode={props.theme}
          onlyRenderVisibleElements
          fitView
          fitViewOptions={{ padding: 0.2 }}
          deleteKeyCode={["Backspace", "Delete"]}
          defaultEdgeOptions={{
            type: "transition",
            animated: false,
            markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
          }}
          connectionLineStyle={{ stroke: "#7c9df5", strokeWidth: 2 }}
          className="bg-[#f7f8fb]"
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#dce2eb" gap={20} size={1} />
          <Controls position="bottom-left" showInteractive={false} />
      </ReactFlow>
      {nodeContextMenu && (
        <NodeContextMenu
          menu={nodeContextMenu}
          menuRef={nodeContextMenuRef}
          nodes={props.nodes}
          isRenaming={isRenamingNode}
          renameValue={renameValue}
          onRenameValueChange={setRenameValue}
          onStartRename={() => setIsRenamingNode(true)}
          onCancelRename={() => setIsRenamingNode(false)}
          onSaveRename={saveContextNodeName}
          onUpdateType={updateContextNodeType}
          onDeleteNode={(nodeId) => {
            props.onDeleteNode(nodeId);
            setNodeContextMenu(null);
          }}
        />
      )}
      {edgeContextMenu && (
        <EdgeContextMenu
          menu={edgeContextMenu}
          menuRef={edgeContextMenuRef}
          isRenaming={isRenamingEdge}
          renameValue={edgeRenameValue}
          onRenameValueChange={setEdgeRenameValue}
          onStartRename={() => setIsRenamingEdge(true)}
          onCancelRename={() => setIsRenamingEdge(false)}
          onSaveRename={saveContextEdgeName}
          onInsertNode={(edgeId) => {
            onInsertNodeOnEdge(edgeId);
            setEdgeContextMenu(null);
          }}
          onDeleteEdge={(edgeId) => {
            onDeleteEdge(edgeId);
            setEdgeContextMenu(null);
          }}
        />
      )}
    </div>
    </CanvasInteractionContext.Provider>
  );
}

export default function WorkflowCanvas(props: WorkflowCanvasProps) {
  return (
    <ReactFlowProvider>
      <CanvasInner {...props} />
    </ReactFlowProvider>
  );
}
