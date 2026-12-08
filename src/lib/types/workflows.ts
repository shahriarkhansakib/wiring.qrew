export type WorkflowStateType = "initial" | "intermediate" | "final";
export type WorkflowTriggerType = "manual" | "webhook";

export interface WorkflowFolderRecord {
  id: string;
  officeId: string;
  name: string;
  parentId: string | null;
}

export interface WorkflowStateRecord {
  id: string;
  workflowId: string;
  key: string;
  label: string;
  type: WorkflowStateType;
  onEnterEvent: string;
  positionX: number;
  positionY: number;
}

export interface WorkflowTransitionRecord {
  id: string;
  workflowId: string;
  sourceStateId: string;
  targetStateId: string;
  label: string;
  triggerType: WorkflowTriggerType;
  allowedRoles: string[];
  event: string;
}

export interface WorkflowVersionRecord {
  id: string;
  workflowId: string;
  version: string;
  publishedAt: string;
  states: WorkflowStateRecord[];
  transitions: WorkflowTransitionRecord[];
}

export interface WorkflowDetailRecord {
  id: string;
  officeId: string;
  folderId: string;
  name: string;
  version: string;
  published: boolean;
  publishedVersionId: string | null;
  updatedAt: string;
  stateCount: number;
  states: WorkflowStateRecord[];
  transitions: WorkflowTransitionRecord[];
  versions: WorkflowVersionRecord[];
}

export interface WorkflowWorkspaceBucket {
  folders: WorkflowFolderRecord[];
  workflows: WorkflowDetailRecord[];
}
