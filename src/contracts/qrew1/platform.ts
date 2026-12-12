// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/Qrew packages/contracts/src/platform.ts
// Commit: 697a1f991c8cc03e7b334bba5240e4ade7bb296f
// Subset: only the exports listed below, each copied verbatim. The one change from the
// source: relative imports drop the `.js` suffix (`./common.js` -> `./common`).
//   - PlatformTenantSummaryDtoSchema / PlatformTenantSummaryDto
//     (served by GET /api/v1/platform/tenants as a bare array, permission platform:tenants:read)
//   - UpdatePlatformTenantStatusRequestSchema / UpdatePlatformTenantStatusRequest
//     (PATCH /api/v1/platform/tenants/{tenantId}/status, permission platform:tenants:manage)
import { z } from 'zod';
import { UuidV7Schema } from './common';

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
