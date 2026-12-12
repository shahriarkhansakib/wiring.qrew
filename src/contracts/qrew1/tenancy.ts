// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/Qrew packages/contracts/src/tenancy.ts
// Commit: a7c0d30455a757347f330a4e2d4848971dc2ed89
// Subset: only the exports listed below, each copied verbatim. The one change from the
// source: relative imports drop the `.js` suffix (`./common.js` -> `./common`).
//   - SlugSchema
//   - CreateTenantRequestSchema / CreateTenantRequest
//   - TenantDtoSchema / TenantDto
//   - TenantWithRoleDtoSchema / TenantWithRoleDto
//   - OfficeDtoSchema / OfficeDto
//   - OfficeAssignmentStatusSchema / OfficeAssignmentStatus
//   - AttachedRoleDtoSchema / AttachedRoleDto
//   - AssignCustomRoleRequestSchema / AssignCustomRoleRequest
//   - TenantPortalSummaryDtoSchema / TenantPortalSummaryDto
//   - OfficeAssignmentDtoSchema / OfficeAssignmentDto
//   - UpdateMemberRoleRequestSchema / UpdateMemberRoleRequest
//   - AssignOfficeMemberRequestSchema / AssignOfficeMemberRequest
//   - UpdateOfficeAssignmentRequestSchema / UpdateOfficeAssignmentRequest
import { z } from 'zod';
import { UuidV7Schema } from './common';

export const SlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(63)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug must contain lowercase letters, numbers, and single hyphens',
  );

export const CreateTenantRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: SlugSchema,
});

export type CreateTenantRequest = z.infer<typeof CreateTenantRequestSchema>;

export const TenantDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string(),
  slug: z.string(),
  status: z.enum(['active', 'suspended']),
  createdAt: z.string(),
});

export type TenantDto = z.infer<typeof TenantDtoSchema>;

export const TenantWithRoleDtoSchema = TenantDtoSchema.extend({
  roleKey: z.string(),
  membershipStatus: z.enum(['active', 'suspended', 'revoked']),
});

export type TenantWithRoleDto = z.infer<typeof TenantWithRoleDtoSchema>;

export const OfficeDtoSchema = z.object({
  id: UuidV7Schema,
  tenantId: UuidV7Schema,
  name: z.string(),
  slug: z.string(),
  status: z.enum(['active', 'archived']),
  createdAt: z.string(),
});

export type OfficeDto = z.infer<typeof OfficeDtoSchema>;

export const OfficeAssignmentStatusSchema = z.enum(['active', 'revoked']);
export type OfficeAssignmentStatus = z.infer<typeof OfficeAssignmentStatusSchema>;

export const AttachedRoleDtoSchema = z.object({
  id: UuidV7Schema,
  key: z.string(),
  name: z.string(),
  scopeType: z.enum(['tenant', 'office']),
  officeId: UuidV7Schema.nullable(),
});

export type AttachedRoleDto = z.infer<typeof AttachedRoleDtoSchema>;

export const AssignCustomRoleRequestSchema = z.object({
  roleId: UuidV7Schema,
});

export type AssignCustomRoleRequest = z.infer<typeof AssignCustomRoleRequestSchema>;

export const TenantPortalSummaryDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string(),
  slug: z.string(),
  status: z.enum(['active', 'suspended']),
});

export type TenantPortalSummaryDto = z.infer<typeof TenantPortalSummaryDtoSchema>;

export const OfficeAssignmentDtoSchema = z.object({
  id: UuidV7Schema,
  tenantId: UuidV7Schema,
  officeId: UuidV7Schema,
  officeName: z.string(),
  officeSlug: z.string(),
  membershipId: UuidV7Schema,
  userId: UuidV7Schema.nullable(),
  userName: z.string(),
  userEmail: z.string().email(),
  roleId: UuidV7Schema,
  roleKey: z.string(),
  roleName: z.string(),
  customRoles: z.array(AttachedRoleDtoSchema).default([]),
  status: OfficeAssignmentStatusSchema,
  createdAt: z.string(),
});

export type OfficeAssignmentDto = z.infer<typeof OfficeAssignmentDtoSchema>;

export const UpdateMemberRoleRequestSchema = z.object({
  roleId: UuidV7Schema,
});

export type UpdateMemberRoleRequest = z.infer<typeof UpdateMemberRoleRequestSchema>;

export const AssignOfficeMemberRequestSchema = z
  .object({
    membershipId: UuidV7Schema.optional(),
    email: z.string().trim().email().optional(),
    roleId: UuidV7Schema,
  })
  .refine((data) => Boolean(data.membershipId) !== Boolean(data.email), {
    message: 'Provide either membershipId or email (not both)',
  });

export type AssignOfficeMemberRequest = z.infer<typeof AssignOfficeMemberRequestSchema>;

export const UpdateOfficeAssignmentRequestSchema = z
  .object({
    roleId: UuidV7Schema.optional(),
    status: OfficeAssignmentStatusSchema.optional(),
  })
  .refine((data) => data.roleId !== undefined || data.status !== undefined, {
    message: 'At least one of roleId or status must be provided',
  });

export type UpdateOfficeAssignmentRequest = z.infer<typeof UpdateOfficeAssignmentRequestSchema>;
