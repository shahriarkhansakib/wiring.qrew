// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Additive contracts for the Member workspace (`/member/[userId]/[view]`).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { OfficeDtoSchema, TenantPortalSummaryDtoSchema } from "../qrew1/tenancy";
import { IsoDateTimeSchema } from "./office-common";

export const MEMBER_ERROR_CODES = {
  /** 404: target user does not exist. */
  memberNotFound: "MEMBER_NOT_FOUND",
  /** 404: department is not inside the member's assigned office or active department memberships. */
  departmentNotFound: "DEPARTMENT_NOT_FOUND",
  /** 404: task does not exist in the target member's checklist. */
  taskNotFound: "MEMBER_TASK_NOT_FOUND",
  /** 409: member has no office assignment to accept tasks against. */
  memberNotAssigned: "MEMBER_NOT_ASSIGNED",
  /** 409: active duty with the same normalized title already exists in this department. */
  taskDuplicate: "MEMBER_TASK_DUPLICATE",
  /** 409: requested status transition is disallowed from the current status. */
  taskInvalidTransition: "MEMBER_TASK_INVALID_TRANSITION",
  /** 409: optimistic status check failed because the task changed concurrently. */
  taskConflict: "MEMBER_TASK_CONFLICT",
  /** 422: request validation failed (one details[] entry per field). */
  validationError: "VALIDATION_ERROR",
} as const;

export type MemberErrorCode = (typeof MEMBER_ERROR_CODES)[keyof typeof MEMBER_ERROR_CODES];

export const MEMBER_TASK_STATUSES = ["Pending", "In Progress", "Completed"] as const;
export const MemberTaskStatusSchema = z.enum(MEMBER_TASK_STATUSES);
export type MemberTaskStatus = z.infer<typeof MemberTaskStatusSchema>;

export const MEMBER_ACCOUNT_STATUSES = ["active", "inactive", "suspended"] as const;
export const MemberAccountStatusSchema = z.enum(MEMBER_ACCOUNT_STATUSES);
export type MemberAccountStatus = z.infer<typeof MemberAccountStatusSchema>;

export const MEMBER_DUTY_STATUSES = ["On Duty", "Upcoming", "Off Duty"] as const;
export const MemberDutyStatusSchema = z.enum(MEMBER_DUTY_STATUSES);
export type MemberDutyStatus = z.infer<typeof MemberDutyStatusSchema>;

export const MEMBER_ACTIVITY_TYPES = ["checkin", "task", "system", "general"] as const;
export const MemberActivityTypeSchema = z.enum(MEMBER_ACTIVITY_TYPES);
export type MemberActivityType = z.infer<typeof MemberActivityTypeSchema>;

export const MEMBER_TASK_PRIORITIES = ["High", "Normal", "Low"] as const;
export const MemberTaskPrioritySchema = z.enum(MEMBER_TASK_PRIORITIES);
export type MemberTaskPriority = z.infer<typeof MemberTaskPrioritySchema>;

export const MEMBER_TASK_FORM_CATEGORIES = [
  "Operations",
  "Inspection",
  "Compliance",
  "Safety",
  "Reporting",
] as const;

export const MEMBER_TASK_CATEGORIES = [
  ...MEMBER_TASK_FORM_CATEGORIES,
  "Dispatch",
  "Security",
  "Audit",
  "Review",
  "Trading",
] as const;
export const MemberTaskCategorySchema = z.enum(MEMBER_TASK_CATEGORIES);
export type MemberTaskCategory = z.infer<typeof MemberTaskCategorySchema>;

export const MEMBER_TASK_LIMITS = {
  titleMin: 1,
  titleMax: 200,
  dueTimeMin: 1,
  dueTimeMax: 60,
} as const;

/** Path params for `/api/v1/members/{userId}/...`. */
export const MemberUserParamsSchema = z
  .object({
    userId: UuidV7Schema,
  })
  .strict();

export type MemberUserParams = z.infer<typeof MemberUserParamsSchema>;

/** Path params for `/api/v1/members/{userId}/tasks/{taskId}`. */
export const MemberTaskParamsSchema = z
  .object({
    userId: UuidV7Schema,
    taskId: UuidV7Schema,
  })
  .strict();

export type MemberTaskParams = z.infer<typeof MemberTaskParamsSchema>;

export const MemberSummaryDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string(),
  email: z.string(),
  status: MemberAccountStatusSchema,
});

export type MemberSummaryDto = z.infer<typeof MemberSummaryDtoSchema>;

export const MemberDepartmentDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  name: z.string(),
  code: z.string(),
  leadName: z.string(),
});

export type MemberDepartmentDto = z.infer<typeof MemberDepartmentDtoSchema>;

export const MemberAssignmentDtoSchema = z.object({
  /** Configured office role label (supports per-office custom roles, matching `OfficeStaffDtoSchema`). */
  officeRole: z.string().trim().min(1).max(120),
  department: MemberDepartmentDtoSchema.nullable(),
  departmentRole: z.string().nullable(),
  shift: z.string(),
  dutyStatus: MemberDutyStatusSchema,
});

export type MemberAssignmentDto = z.infer<typeof MemberAssignmentDtoSchema>;

/** `GET /api/v1/members/{userId}/workspace` — member profile and office/department context. */
export const MemberWorkspaceDtoSchema = z.object({
  member: MemberSummaryDtoSchema,
  tenant: TenantPortalSummaryDtoSchema.nullable(),
  office: OfficeDtoSchema.nullable(),
  assignment: MemberAssignmentDtoSchema.nullable(),
});

export type MemberWorkspaceDto = z.infer<typeof MemberWorkspaceDtoSchema>;

export const MemberTaskDtoSchema = z.object({
  id: UuidV7Schema,
  userId: UuidV7Schema,
  deptId: UuidV7Schema,
  title: z.string(),
  status: MemberTaskStatusSchema,
  priority: MemberTaskPrioritySchema,
  dueTime: z.string(),
  category: MemberTaskCategorySchema,
});

export type MemberTaskDto = z.infer<typeof MemberTaskDtoSchema>;

export const MemberTaskListResponseSchema = z.array(MemberTaskDtoSchema);
export type MemberTaskListResponse = z.infer<typeof MemberTaskListResponseSchema>;

export const CreateMemberTaskRequestSchema = z
  .object({
    deptId: UuidV7Schema,
    title: z
      .string()
      .trim()
      .min(MEMBER_TASK_LIMITS.titleMin, "Duty description is required.")
      .max(
        MEMBER_TASK_LIMITS.titleMax,
        `Duty description must be ${MEMBER_TASK_LIMITS.titleMax} characters or fewer`,
      ),
    category: MemberTaskCategorySchema,
    priority: MemberTaskPrioritySchema,
    dueTime: z
      .string()
      .trim()
      .min(MEMBER_TASK_LIMITS.dueTimeMin, "Due time is required.")
      .max(
        MEMBER_TASK_LIMITS.dueTimeMax,
        `Due time must be ${MEMBER_TASK_LIMITS.dueTimeMax} characters or fewer`,
      ),
  })
  .strict();

export type CreateMemberTaskRequest = z.infer<typeof CreateMemberTaskRequestSchema>;

export const UpdateMemberTaskStatusRequestSchema = z
  .object({
    status: z.enum(["In Progress", "Completed"]),
    expectedStatus: MemberTaskStatusSchema.optional(),
  })
  .strict();

export type UpdateMemberTaskStatusRequest = z.infer<typeof UpdateMemberTaskStatusRequestSchema>;

export const MemberActivityDtoSchema = z.object({
  id: UuidV7Schema,
  userId: UuidV7Schema,
  title: z.string(),
  description: z.string(),
  /** ISO 8601 UTC timestamp (`IsoDateTimeSchema`); UI formats relative Today/Yesterday labels. */
  createdAt: IsoDateTimeSchema,
  type: MemberActivityTypeSchema,
});

export type MemberActivityDto = z.infer<typeof MemberActivityDtoSchema>;

export const MemberActivityListResponseSchema = z.array(MemberActivityDtoSchema);
export type MemberActivityListResponse = z.infer<typeof MemberActivityListResponseSchema>;
