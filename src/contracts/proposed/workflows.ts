// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Office-scoped workflow graph contracts based on QrewFlow's WorkflowDatabaseExport shape.
import { z } from "zod";

export const WorkflowStateTypeSchema = z.enum(["initial", "intermediate", "final"]);
export type WorkflowStateTypeDto = z.infer<typeof WorkflowStateTypeSchema>;

export const WorkflowTriggerTypeSchema = z.enum(["manual", "webhook"]);
export type WorkflowTriggerTypeDto = z.infer<typeof WorkflowTriggerTypeSchema>;

export const WorkflowFolderDtoSchema = z.object({
  id: z.string().min(1),
  officeId: z.string().min(1),
  name: z.string().min(1),
  parentId: z.string().nullable(),
});
export type WorkflowFolderDto = z.infer<typeof WorkflowFolderDtoSchema>;

export const WorkflowStateDtoSchema = z.object({
  id: z.string().min(1),
  workflowId: z.string().min(1),
  key: z.string().min(1),
  label: z.string().min(1),
  type: WorkflowStateTypeSchema,
  onEnterEvent: z.string(),
  positionX: z.number().finite(),
  positionY: z.number().finite(),
});
export type WorkflowStateDto = z.infer<typeof WorkflowStateDtoSchema>;

export const WorkflowTransitionDtoSchema = z.object({
  id: z.string().min(1),
  workflowId: z.string().min(1),
  sourceStateId: z.string().min(1),
  targetStateId: z.string().min(1),
  label: z.string().min(1),
  triggerType: WorkflowTriggerTypeSchema,
  allowedRoles: z.array(z.string().min(1)),
  event: z.string(),
});
export type WorkflowTransitionDto = z.infer<typeof WorkflowTransitionDtoSchema>;

export const WorkflowSummaryDtoSchema = z.object({
  id: z.string().min(1),
  officeId: z.string().min(1),
  folderId: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  published: z.boolean(),
  updatedAt: z.string(),
  stateCount: z.number().int().nonnegative(),
});
export type WorkflowSummaryDto = z.infer<typeof WorkflowSummaryDtoSchema>;

export const WorkflowDetailDtoSchema = WorkflowSummaryDtoSchema.extend({
  states: z.array(WorkflowStateDtoSchema),
  transitions: z.array(WorkflowTransitionDtoSchema),
});
export type WorkflowDetailDto = z.infer<typeof WorkflowDetailDtoSchema>;

export const WorkflowWorkspaceResponseSchema = z.object({
  folders: z.array(WorkflowFolderDtoSchema),
  workflows: z.array(WorkflowDetailDtoSchema),
});
export type WorkflowWorkspaceResponse = z.infer<typeof WorkflowWorkspaceResponseSchema>;

export const CreateWorkflowFolderRequestSchema = z.object({
  name: z.string().trim().min(1, "Folder name is required"),
  parentId: z.string().nullable().optional(),
});
export type CreateWorkflowFolderRequest = z.infer<typeof CreateWorkflowFolderRequestSchema>;

export const RenameWorkflowFolderRequestSchema = z.object({
  name: z.string().trim().min(1, "Folder name is required"),
});
export type RenameWorkflowFolderRequest = z.infer<typeof RenameWorkflowFolderRequestSchema>;

export const CreateWorkflowRequestSchema = z.object({
  folderId: z.string().min(1, "Folder id is required"),
  name: z.string().trim().min(1, "Workflow name is required"),
  version: z.string().min(1).optional(),
  states: z.array(WorkflowStateDtoSchema.omit({ workflowId: true })).optional(),
  transitions: z.array(WorkflowTransitionDtoSchema.omit({ workflowId: true })).optional(),
});
export type CreateWorkflowRequest = z.infer<typeof CreateWorkflowRequestSchema>;

export const UpdateWorkflowRequestSchema = z.object({
  name: z.string().trim().min(1).optional(),
  folderId: z.string().min(1).optional(),
});
export type UpdateWorkflowRequest = z.infer<typeof UpdateWorkflowRequestSchema>;

export const SaveWorkflowGraphRequestSchema = z.object({
  states: z.array(WorkflowStateDtoSchema.omit({ workflowId: true })),
  transitions: z.array(WorkflowTransitionDtoSchema.omit({ workflowId: true })),
});
export type SaveWorkflowGraphRequest = z.infer<typeof SaveWorkflowGraphRequestSchema>;

export interface WorkflowGraphValidationDetail {
  field: string;
  message: string;
}

export function validateWorkflowGraphRules(
  states: ReadonlyArray<Pick<WorkflowStateDto, "id" | "key" | "type">>,
  transitions: ReadonlyArray<Pick<WorkflowTransitionDto, "id" | "sourceStateId" | "targetStateId">>,
): WorkflowGraphValidationDetail[] {
  const details: WorkflowGraphValidationDetail[] = [];

  const initialCount = states.filter((s) => s.type === "initial").length;
  if (initialCount !== 1) {
    details.push({
      field: "states",
      message: "Workflow must have exactly one initial state.",
    });
  }

  const finalCount = states.filter((s) => s.type === "final").length;
  if (finalCount < 1) {
    details.push({
      field: "states",
      message: "Workflow must have at least one final state.",
    });
  }

  const seenKeys = new Set<string>();
  for (const state of states) {
    const normalized = state.key.trim().toLowerCase();
    if (!normalized) {
      details.push({ field: `states.${state.id}.key`, message: "State key is required." });
      continue;
    }
    if (seenKeys.has(normalized)) {
      details.push({
        field: `states.${state.id}.key`,
        message: `Duplicate state key "${state.key}" within workflow.`,
      });
    }
    seenKeys.add(normalized);
  }

  const stateIds = new Set(states.map((s) => s.id));
  for (const transition of transitions) {
    if (!stateIds.has(transition.sourceStateId) || !stateIds.has(transition.targetStateId)) {
      details.push({
        field: `transitions.${transition.id}`,
        message: "Every transition must join two states of the same workflow.",
      });
    }
  }

  return details;
}
