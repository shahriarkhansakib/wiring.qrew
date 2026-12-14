// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/Qrew packages/contracts/src/platform.ts
// Commit: cf144254de0f2ca1c6241ceb1c44fbd4d5944809
// Subset: only the exports listed below, each copied verbatim. The one change from the
// source: relative imports drop the `.js` suffix (`./common.js` -> `./common`).
//   - PrincipalTypeSchema / PrincipalType
//   - EntryScopeSchema / EntryScope
//   - PlatformRoleKeySchema / PlatformRoleKeyDto
//   - AccessContextDtoSchema / AccessContextDto
//     (served by GET /api/v1/access-context)
//   - PlatformTenantSummaryDtoSchema / PlatformTenantSummaryDto
//     (served by GET /api/v1/platform/tenants as a bare array, permission platform:tenants:read)
//   - UpdatePlatformTenantStatusRequestSchema / UpdatePlatformTenantStatusRequest
//     (PATCH /api/v1/platform/tenants/{tenantId}/status, permission platform:tenants:manage)
import { z } from 'zod';
import { AuthenticatedUserDtoSchema } from './auth';
import { UuidV7Schema } from './common';

export const PrincipalTypeSchema = z.enum(['admin', 'user']);
export type PrincipalType = z.infer<typeof PrincipalTypeSchema>;

export const EntryScopeSchema = z.enum(['platform', 'tenant', 'office']);
export type EntryScope = z.infer<typeof EntryScopeSchema>;

export const PlatformRoleKeySchema = z.enum(['super_admin', 'platform_admin']);
export type PlatformRoleKeyDto = z.infer<typeof PlatformRoleKeySchema>;

export const AccessContextDtoSchema = z.object({
  principalType: PrincipalTypeSchema,
  platformRoleKey: PlatformRoleKeySchema.nullable(),
  requirePlatformMfa: z.boolean(),
  mfaRequired: z.boolean(),
  entryScope: EntryScopeSchema,
  defaultTenantId: UuidV7Schema.nullable(),
  defaultOfficeId: UuidV7Schema.nullable(),
  defaultRedirectPath: z.string(),
  user: AuthenticatedUserDtoSchema,
});

export type AccessContextDto = z.infer<typeof AccessContextDtoSchema>;

export const PlatformTenantSummaryDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string(),
  slug: z.string(),
  status: z.enum(['active', 'suspended']),
  memberCount: z.number().int().nonnegative(),
  officeCount: z.number().int().nonnegative(),
  createdAt: z.string(),
});

export type PlatformTenantSummaryDto = z.infer<typeof PlatformTenantSummaryDtoSchema>;

export const UpdatePlatformTenantStatusRequestSchema = z.object({
  status: z.enum(['active', 'suspended']),
  reason: z.string().trim().min(3).max(500).optional(),
});

export type UpdatePlatformTenantStatusRequest = z.infer<
  typeof UpdatePlatformTenantStatusRequestSchema
>;
