"use client";

import {
  EdgeChangeset,
  NodeChangeset,
  addEdge,
  type Connection,
  type XYPosition,
} from "@xyflow/react";
import { useCallback } from "react";
import { createId } from "@/features/qrewflow/lib/qrewflow-workspace-helpers";
import { layoutWorkflow, validateWorkflow } from "@/features/qrewflow/lib/workflow";
import type {
  StateFlowNode,
  StateNodeData,
  TransitionFlowEdge,
  WorkflowFile,
} from "@/features/qrewflow/types/workflow";

interface UseQrewFlowCanvasGraphOptions {
  activeWorkflow: WorkflowFile | undefined;
  nodes: StateFlowNode[];
  edges: TransitionFlowEdge[];
  pushCanvasHistory: () => void;
  updateActiveWorkflow: (updater: (workflow: WorkflowFile) => WorkflowFile, markUpdated?: boolean) => void;
  setSelection: (id: string | null) => void;
  setNotice: (notice: { kind: "success" | "error" | "info"; text: string } | null) => void;
}

export function useQrewFlowCanvasGraph({
  activeWorkflow,
  nodes,
  edges,
  pushCanvasHistory,
  updateActiveWorkflow,
  setSelection,
  setNotice,
}: UseQrewFlowCanvasGraphOptions) {
  const updateNode = useCallback((id: string, data: StateNodeData) => {
    pushCanvasHistory();
    updateActiveWorkflow((workflow) => ({
      ...workflow,
      published: false,
      nodes: workflow.nodes.map((node) => (node.id === id ? { ...node, data } : node)),
    }));
  }, [pushCanvasHistory, updateActiveWorkflow]);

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
  }, [edges, nodes, pushCanvasHistory, setNotice, updateActiveWorkflow]);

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
  }, [edges, pushCanvasHistory, setNotice, setSelection, updateActiveWorkflow]);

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
  }, [activeWorkflow, nodes.length, pushCanvasHistory, setSelection, updateActiveWorkflow]);

  const deleteEdge = useCallback((edgeId: string) => {
    onEdgesChange(new EdgeChangeset([{ id: edgeId, type: "remove" }]));
    setSelection(null);
  }, [onEdgesChange, setSelection]);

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
  }, [edges, nodes, pushCanvasHistory, setSelection, updateActiveWorkflow]);

  const autoLayout = () => {
    if (!activeWorkflow) return;
    pushCanvasHistory();
    updateActiveWorkflow((workflow) => ({
      ...workflow,
      published: false,
      nodes: layoutWorkflow(workflow.nodes, workflow.edges),
    }));
  };

  return {
    updateNode,
    onNodesChange,
    onEdgesChange,
    isValidConnection,
    onConnect,
    addStateAtPosition,
    deleteEdge,
    updateEdgeLabel,
    insertNodeOnEdge,
    autoLayout,
  };
}
