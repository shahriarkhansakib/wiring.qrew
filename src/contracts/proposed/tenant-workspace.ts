// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Tenant Overview, Offices & Members contract (Issue #73).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { AttachedRoleDtoSchema, OfficeDtoSchema, SlugSchema, TenantDtoSchema } from "../qrew1/tenancy";
import { IsoDateTimeSchema } from "./office-common";
import { OfficeLifecycleStatusSchema, TenantLifecycleStatusSchema } from "./platform-tenants";

export const TENANT_WORKSPACE_ERROR_CODES = {
  validationError: "VALIDATION_ERROR",
  invalidJson: "INVALID_JSON",
  tenantNotFound: "TENANT_NOT_FOUND",
  tenantArchived: "TENANT_ARCHIVED",
  officeNotFound: "OFFICE_NOT_FOUND",
  officeNotArchived: "OFFICE_NOT_ARCHIVED",
  officeSlugConflict: "OFFICE_SLUG_CONFLICT",
  userNotFound: "USER_NOT_FOUND",
  memberNotFound: "MEMBER_NOT_FOUND",
  memberAlreadyExists: "MEMBER_ALREADY_EXISTS",
  lastTenantAdmin: "LAST_TENANT_ADMIN",
  platformOwnerRestricted: "PLATFORM_OWNER_RESTRICTED",
} as const;

export const TenantOfficeDtoSchema = OfficeDtoSchema.extend({
  location: z.string(),
  staffCount: z.number().int().nonnegative(),
  lifecycleStatus: OfficeLifecycleStatusSchema,
});

export type TenantOfficeDto = z.infer<typeof TenantOfficeDtoSchema>;

export const TenantOfficeListResponseSchema = z.array(TenantOfficeDtoSchema);

export type TenantOfficeListResponse = z.infer<typeof TenantOfficeListResponseSchema>;

export const CreateTenantOfficeRequestSchema = z
  .object({
    name: z.string().trim().min(1, "Office name is required").max(160),
    slug: SlugSchema.optional(),
    location: z.string().trim().max(200).optional(),
  })
  .strict();

export type CreateTenantOfficeRequest = z.infer<typeof CreateTenantOfficeRequestSchema>;

export const UpdateTenantOfficeRequestSchema = z
  .object({
    name: z.string().trim().min(1, "Office name cannot be empty").max(160).optional(),
    location: z.string().trim().max(200).optional(),
    lifecycleStatus: OfficeLifecycleStatusSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.location !== undefined ||
      value.lifecycleStatus !== undefined,
    { message: "At least one field must be provided" }
  );

export type UpdateTenantOfficeRequest = z.infer<typeof UpdateTenantOfficeRequestSchema>;

export const TenantMemberStatusSchema = z.enum(["active", "suspended", "revoked"]);

export type TenantMemberStatus = z.infer<typeof TenantMemberStatusSchema>;

export const TenantMemberUserDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string(),
  email: z.string(),
  platformRole: z.string(),
});

export type TenantMemberUserDto = z.infer<typeof TenantMemberUserDtoSchema>;

export const TenantMemberDtoSchema = z.object({
  id: UuidV7Schema,
  tenantId: UuidV7Schema,
  userId: UuidV7Schema,
  tenantRole: z.string(),
  roleId: UuidV7Schema.optional(),
  roleKey: z.string().optional(),
  customRoles: z.array(AttachedRoleDtoSchema).optional(),
  status: TenantMemberStatusSchema,
  joinedAt: IsoDateTimeSchema,
  user: TenantMemberUserDtoSchema,
});

export type TenantMemberDto = z.infer<typeof TenantMemberDtoSchema>;

export const TenantAssignableRoleDtoSchema = z.object({
  name: z.string(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
  isCustom: z.boolean(),
  scopeType: z.enum(["tenant", "office"]),
});

export type TenantAssignableRoleDto = z.infer<typeof TenantAssignableRoleDtoSchema>;

export const TenantCandidateUserDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string(),
  email: z.string(),
  platformRole: z.string(),
});

export type TenantCandidateUserDto = z.infer<typeof TenantCandidateUserDtoSchema>;

export const TenantMembersDirectoryDtoSchema = z.object({
  members: z.array(TenantMemberDtoSchema),
  assignableRoles: z.array(TenantAssignableRoleDtoSchema),
  /**
   * Mock-only convenience list for the browser prototype. Never returned by `qrew1`
   * (to prevent cross-tenant platform user enumeration); `qrew1` invites new members by `email`.
   */
  candidateUsers: z
    .array(TenantCandidateUserDtoSchema)
    .optional()
    .describe(
      "Mock-only prototype field; never returned by qrew1 (invite new members by email)."
    ),
});

export type TenantMembersDirectoryDto = z.infer<typeof TenantMembersDirectoryDtoSchema>;

export const AddTenantMemberRequestSchema = z
  .object({
    userId: UuidV7Schema.optional(),
    name: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().email("Enter a valid email address").optional(),
    tenantRole: z.string().trim().min(1, "Tenant role is required").max(80),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.userId && !value.email) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Select an existing user or enter a valid email address",
      });
    }
  });

export type AddTenantMemberRequest = z.infer<typeof AddTenantMemberRequestSchema>;

export const UpdateTenantMemberRequestSchema = z
  .object({
    tenantRole: z.string().trim().min(1, "Tenant role is required").max(80),
  })
  .strict();

export type UpdateTenantMemberRequest = z.infer<typeof UpdateTenantMemberRequestSchema>;

export const TenantOverviewDtoSchema = TenantDtoSchema.extend({
  lifecycleStatus: TenantLifecycleStatusSchema,
  ownerName: z.string(),
  ownerEmail: z.string(),
  planKey: z.string(),
  officeCount: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
  offices: z.array(TenantOfficeDtoSchema),
  members: z.array(TenantMemberDtoSchema),
});

export type TenantOverviewDto = z.infer<typeof TenantOverviewDtoSchema>;
