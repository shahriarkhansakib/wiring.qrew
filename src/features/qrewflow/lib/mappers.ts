import type {
  SaveWorkflowGraphRequest,
  WorkflowDetailDto,
  WorkflowWorkspaceResponse,
} from "@/contracts";
import type {
  StateFlowNode,
  TransitionFlowEdge,
  WorkflowFile,
  WorkflowRole,
  WorkflowWorkspace,
} from "@/features/qrewflow/types/workflow";

export function dtoToWorkflowFile(dto: WorkflowDetailDto): WorkflowFile {
  const nodes: StateFlowNode[] = dto.states.map((s) => ({
    id: s.id,
    type: "state",
    position: { x: s.positionX, y: s.positionY },
    data: {
      label: s.label,
      key: s.key,
      type: s.type,
      onEnterEvent: s.onEnterEvent,
    },
  }));

  const edges: TransitionFlowEdge[] = dto.transitions.map((t) => ({
    id: t.id,
    source: t.sourceStateId,
    target: t.targetStateId,
    type: "transition",
    animated: false,
    data: {
      label: t.label,
      triggerType: t.triggerType,
      allowedRoles: t.allowedRoles as WorkflowRole[],
      event: t.event,
    },
  }));

  return {
    id: dto.id,
    folderId: dto.folderId,
    name: dto.name,
    version: dto.version,
    published: dto.published,
    updatedAt: dto.updatedAt,
    nodes,
    edges,
  };
}

export function dtoToWorkspace(dto: WorkflowWorkspaceResponse): WorkflowWorkspace {
  return {
    folders: dto.folders.map((f) => ({
      id: f.id,
      name: f.name,
      parentId: f.parentId,
    })),
    workflows: dto.workflows.map(dtoToWorkflowFile),
  };
}

export function workflowFileToGraphRequest(workflow: WorkflowFile): SaveWorkflowGraphRequest {
  return {
    states: workflow.nodes.map((node) => ({
      id: node.id,
      key: node.data.key,
      label: node.data.label,
      type: node.data.type,
      onEnterEvent: node.data.onEnterEvent,
      positionX: node.position.x,
      positionY: node.position.y,
    })),
    transitions: workflow.edges.map((edge) => ({
      id: edge.id,
      sourceStateId: edge.source,
      targetStateId: edge.target,
      label: edge.data?.label ?? "Continue",
      triggerType: edge.data?.triggerType ?? "manual",
      allowedRoles: edge.data?.allowedRoles ?? ["tenant_owner", "office_manager", "staff"],
      event: edge.data?.event ?? "",
    })),
  };
}
