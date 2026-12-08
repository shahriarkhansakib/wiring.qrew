// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Office-scoped QrewFlow workflow & folder contracts with UUIDv7 ids, immutable published versions,
// and graph publish validation rules. Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import {
  IsoDateTimeSchema,
  OFFICE_ERROR_CODES,
  OfficeRouteParamsSchema,
} from "./office-common";

export const WORKFLOW_ERROR_CODES = {
  officeNotFound: OFFICE_ERROR_CODES.officeNotFound,
  folderNotFound: "FOLDER_NOT_FOUND",
  folderNotEmpty: "FOLDER_NOT_EMPTY",
  workflowNotFound: "WORKFLOW_NOT_FOUND",
  validationError: OFFICE_ERROR_CODES.validationError,
} as const;

export const WorkflowFolderRouteParamsSchema = OfficeRouteParamsSchema.extend({
  folderId: UuidV7Schema,
}).strict();

export type WorkflowFolderRouteParams = z.infer<typeof WorkflowFolderRouteParamsSchema>;

export const WorkflowRouteParamsSchema = OfficeRouteParamsSchema.extend({
  workflowId: UuidV7Schema,
}).strict();

export type WorkflowRouteParams = z.infer<typeof WorkflowRouteParamsSchema>;

export const WorkflowStateTypeSchema = z.enum(["initial", "intermediate", "final"]);
export type WorkflowStateTypeDto = z.infer<typeof WorkflowStateTypeSchema>;

export const WorkflowTriggerTypeSchema = z.enum(["manual", "webhook"]);
export type WorkflowTriggerTypeDto = z.infer<typeof WorkflowTriggerTypeSchema>;

export const WorkflowFolderDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  name: z.string().trim().min(1),
  parentId: UuidV7Schema.nullable(),
});
export type WorkflowFolderDto = z.infer<typeof WorkflowFolderDtoSchema>;

export const WorkflowStateDtoSchema = z.object({
  id: UuidV7Schema,
  workflowId: UuidV7Schema,
  key: z.string().min(1),
  label: z.string().min(1),
  type: WorkflowStateTypeSchema,
  onEnterEvent: z.string(),
  positionX: z.number().finite(),
  positionY: z.number().finite(),
});
export type WorkflowStateDto = z.infer<typeof WorkflowStateDtoSchema>;

export const WorkflowTransitionDtoSchema = z.object({
  id: UuidV7Schema,
  workflowId: UuidV7Schema,
  sourceStateId: UuidV7Schema,
  targetStateId: UuidV7Schema,
  label: z.string().min(1),
  triggerType: WorkflowTriggerTypeSchema,
  allowedRoles: z.array(z.string().min(1)),
  event: z.string(),
});
export type WorkflowTransitionDto = z.infer<typeof WorkflowTransitionDtoSchema>;

/** Immutable snapshot created each time a workflow draft is published. */
export const WorkflowVersionDtoSchema = z.object({
  id: UuidV7Schema,
  workflowId: UuidV7Schema,
  version: z.string().min(1),
  publishedAt: IsoDateTimeSchema,
  states: z.array(WorkflowStateDtoSchema),
  transitions: z.array(WorkflowTransitionDtoSchema),
});
export type WorkflowVersionDto = z.infer<typeof WorkflowVersionDtoSchema>;

export const WorkflowSummaryDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  folderId: UuidV7Schema,
  name: z.string().trim().min(1),
  version: z.string().min(1),
  published: z.boolean(),
  publishedVersionId: UuidV7Schema.nullable(),
  updatedAt: IsoDateTimeSchema,
  stateCount: z.number().int().nonnegative(),
});
export type WorkflowSummaryDto = z.infer<typeof WorkflowSummaryDtoSchema>;

export const WorkflowDetailDtoSchema = WorkflowSummaryDtoSchema.extend({
  states: z.array(WorkflowStateDtoSchema),
  transitions: z.array(WorkflowTransitionDtoSchema),
  versions: z.array(WorkflowVersionDtoSchema),
});
export type WorkflowDetailDto = z.infer<typeof WorkflowDetailDtoSchema>;

export const WorkflowWorkspaceResponseSchema = z.object({
  folders: z.array(WorkflowFolderDtoSchema),
  workflows: z.array(WorkflowDetailDtoSchema),
});
export type WorkflowWorkspaceResponse = z.infer<typeof WorkflowWorkspaceResponseSchema>;

export const CreateWorkflowFolderRequestSchema = z
  .object({
    name: z.string().trim().min(1, "Folder name is required"),
    parentId: UuidV7Schema.nullable().optional(),
  })
  .strict();
export type CreateWorkflowFolderRequest = z.infer<typeof CreateWorkflowFolderRequestSchema>;

export const RenameWorkflowFolderRequestSchema = z
  .object({
    name: z.string().trim().min(1, "Folder name is required"),
  })
  .strict();
export type RenameWorkflowFolderRequest = z.infer<typeof RenameWorkflowFolderRequestSchema>;

export const CreateWorkflowRequestSchema = z
  .object({
    folderId: UuidV7Schema,
    name: z.string().trim().min(1, "Workflow name is required"),
    version: z.string().trim().min(1).optional(),
    states: z.array(WorkflowStateDtoSchema.omit({ workflowId: true })).optional(),
    transitions: z.array(WorkflowTransitionDtoSchema.omit({ workflowId: true })).optional(),
  })
  .strict();
export type CreateWorkflowRequest = z.infer<typeof CreateWorkflowRequestSchema>;

export const UpdateWorkflowRequestSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    folderId: UuidV7Schema.optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.name === undefined && body.folderId === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one field to update",
      });
    }
  });
export type UpdateWorkflowRequest = z.infer<typeof UpdateWorkflowRequestSchema>;

export const SaveWorkflowGraphRequestSchema = z
  .object({
    states: z.array(WorkflowStateDtoSchema.omit({ workflowId: true })),
    transitions: z.array(WorkflowTransitionDtoSchema.omit({ workflowId: true })),
  })
  .strict();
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
