import { uuidV7 } from "@/lib/uuid-v7";
import type { StateFlowNode, TransitionFlowEdge, WorkflowFile } from "@/features/qrewflow/types/workflow";

export const STORAGE_KEY = "qrewflow-workspace-v1";
export const LEGACY_STORAGE_KEY = "orbit-workflow-workspace-v1";
export const EMPTY_NODES: StateFlowNode[] = [];
export const EMPTY_EDGES: TransitionFlowEdge[] = [];

export type CanvasSnapshot = Pick<WorkflowFile, "nodes" | "edges">;
export type CanvasHistory = { past: CanvasSnapshot[]; future: CanvasSnapshot[] };
export type CanvasDragSnapshot = { workflowId: string; snapshot: CanvasSnapshot };

export function createId(_prefix: string) {
  void _prefix;
  return uuidV7();
}

export function formatLastUpdated(value?: string) {
  if (!value) return "Not updated";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not updated";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function snapshotCanvas(nodes: StateFlowNode[], edges: TransitionFlowEdge[]): CanvasSnapshot {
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

export function newWorkflow(id: string, name: string, folderId: string): WorkflowFile {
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

export function cloneWorkflowFile(original: WorkflowFile): WorkflowFile {
  const workflowId = createId("workflow");
  const idMap = new Map(original.nodes.map((node) => [node.id, createId("state")]));
  return {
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
}
