// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Tenant Roles Studio contract (Issue #74).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { IsoDateTimeSchema } from "./office-common";
import { PermissionKeySchema } from "./permission-catalog";

export const TENANT_ROLE_ERROR_CODES = {
  validationError: "VALIDATION_ERROR",
  tenantNotFound: "TENANT_NOT_FOUND",
  officeNotFound: "OFFICE_NOT_FOUND",
  roleNotFound: "ROLE_NOT_FOUND",
  roleBuiltIn: "ROLE_BUILT_IN",
  roleInUse: "ROLE_IN_USE",
  invalidJson: "INVALID_JSON",
} as const;

export const TenantRoleScopeSchema = z.enum(["tenant", "office"]);
export type TenantRoleScope = z.infer<typeof TenantRoleScopeSchema>;

export const TenantStudioRoleDtoSchema = z.object({
  id: UuidV7Schema,
  tenantId: UuidV7Schema.nullable(),
  officeId: UuidV7Schema.nullable(),
  scopeType: TenantRoleScopeSchema,
  key: z.string().trim().min(2).max(63),
  name: z.string().trim().min(2).max(80),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable(),
  isSystem: z.boolean(),
  permissions: z.array(PermissionKeySchema),
  createdAt: IsoDateTimeSchema,
});

export type TenantStudioRoleDto = z.infer<typeof TenantStudioRoleDtoSchema>;

export const TenantRoleOfficeSummaryDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string(),
  slug: z.string(),
});

export type TenantRoleOfficeSummaryDto = z.infer<typeof TenantRoleOfficeSummaryDtoSchema>;

export const TenantRolesListDtoSchema = z.object({
  roles: z.array(TenantStudioRoleDtoSchema),
  offices: z.array(TenantRoleOfficeSummaryDtoSchema),
});

export type TenantRolesListDto = z.infer<typeof TenantRolesListDtoSchema>;

export const CreateTenantRoleRequestSchema = z
  .object({
    name: z.string().trim().min(2, "Role name must be at least 2 characters").max(80),
    key: z
      .string()
      .trim()
      .min(2, "Role key must be at least 2 characters")
      .max(63)
      .regex(
        /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/,
        "Role key must contain lowercase letters, numbers, hyphens, or underscores"
      ),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-f]{6}$/i, "Color must be a 6-digit hex code")
      .optional(),
    scopeType: TenantRoleScopeSchema,
    officeId: UuidV7Schema.nullable().optional(),
    permissions: z.array(PermissionKeySchema).max(500),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.scopeType === "office" && !value.officeId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["officeId"],
        message: "Office-scoped roles require an officeId",
      });
    }
    if (value.scopeType === "tenant" && value.officeId != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["officeId"],
        message: "Tenant-scoped roles cannot specify an officeId",
      });
    }
  });

export type CreateTenantRoleRequest = z.infer<typeof CreateTenantRoleRequestSchema>;

export const UpdateTenantRoleRequestSchema = z
  .object({
    name: z.string().trim().min(2, "Role name must be at least 2 characters").max(80).optional(),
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
      value.name !== undefined || value.color !== undefined || value.permissions !== undefined,
    { message: "At least one field must be provided" }
  );

export type UpdateTenantRoleRequest = z.infer<typeof UpdateTenantRoleRequestSchema>;
