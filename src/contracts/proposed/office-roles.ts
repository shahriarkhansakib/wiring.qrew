// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office Roles & Permissions studio contract (Issue #77).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { PermissionKeySchema } from "./permission-catalog";

export const OFFICE_ROLE_ERROR_CODES = {
  validationError: "VALIDATION_ERROR",
  officeNotFound: "OFFICE_NOT_FOUND",
  roleNotFound: "ROLE_NOT_FOUND",
  roleBuiltIn: "ROLE_BUILT_IN",
  roleInUse: "ROLE_IN_USE",
  roleNotResettable: "ROLE_NOT_RESETTABLE",
  userNotFound: "USER_NOT_FOUND",
  memberAlreadyAssigned: "MEMBER_ALREADY_ASSIGNED",
  invalidJson: "INVALID_JSON",
} as const;

export const OfficeRoleDtoSchema = z.object({
  id: UuidV7Schema,
  key: z.string().trim().min(1).max(80),
  name: z.string().trim().min(2).max(80),
  description: z.string().max(400),
  scopeType: z.literal("office"),
  isSystem: z.boolean(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  tenantId: UuidV7Schema.nullable(),
  officeId: UuidV7Schema.nullable(),
  permissions: z.array(PermissionKeySchema),
});

export type OfficeRoleDto = z.infer<typeof OfficeRoleDtoSchema>;

export const OfficeRoleStaffMemberDtoSchema = z.object({
  userId: UuidV7Schema,
  name: z.string(),
  email: z.string(),
  officeRole: z.string(),
  tenantRole: z.string().nullable(),
  platformRole: z.string(),
  status: z.string(),
});

export type OfficeRoleStaffMemberDto = z.infer<typeof OfficeRoleStaffMemberDtoSchema>;

export const OfficeEligibleMemberDtoSchema = z.object({
  userId: UuidV7Schema,
  name: z.string(),
  email: z.string(),
  tenantRole: z.string(),
});

export type OfficeEligibleMemberDto = z.infer<typeof OfficeEligibleMemberDtoSchema>;

export const OfficeRolesStudioDtoSchema = z.object({
  office: z.object({
    id: UuidV7Schema,
    tenantId: UuidV7Schema,
    name: z.string(),
    slug: z.string(),
  }),
  roles: z.array(OfficeRoleDtoSchema),
  staff: z.array(OfficeRoleStaffMemberDtoSchema),
  eligibleTenantMembers: z.array(OfficeEligibleMemberDtoSchema),
});

export type OfficeRolesStudioDto = z.infer<typeof OfficeRolesStudioDtoSchema>;

export const CreateOfficeRoleRequestSchema = z
  .object({
    name: z.string().trim().min(2, "Role name must be at least 2 characters").max(80),
    description: z.string().trim().max(300).optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-f]{6}$/i, "Color must be a 6-digit hex code")
      .optional(),
    permissions: z.array(PermissionKeySchema).max(500),
  })
  .strict();

export type CreateOfficeRoleRequest = z.infer<typeof CreateOfficeRoleRequestSchema>;

export const UpdateOfficeRoleRequestSchema = z
  .object({
    name: z.string().trim().min(2, "Role name must be at least 2 characters").max(80).optional(),
    description: z.string().trim().max(300).optional(),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-f]{6}$/i, "Color must be a 6-digit hex code")
      .optional(),
    permissions: z.array(PermissionKeySchema).max(500).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.description !== undefined ||
      value.color !== undefined ||
      value.permissions !== undefined,
    { message: "At least one field must be provided" }
  );

export type UpdateOfficeRoleRequest = z.infer<typeof UpdateOfficeRoleRequestSchema>;

export const AssignOfficeRoleMemberRequestSchema = z
  .object({
    userId: UuidV7Schema,
    roleId: UuidV7Schema,
  })
  .strict();

export type AssignOfficeRoleMemberRequest = z.infer<typeof AssignOfficeRoleMemberRequestSchema>;

export const UpdateOfficeRoleMemberRequestSchema = z
  .object({
    roleId: UuidV7Schema,
  })
  .strict();

export type UpdateOfficeRoleMemberRequest = z.infer<typeof UpdateOfficeRoleMemberRequestSchema>;
