// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/qrew1 packages/contracts/src/platform.ts
// Commit: ad5229128717f59f8e0faf47c1138816d75e251e
// Subset: only the exports listed below, each copied verbatim. The one change from the
// source: relative imports drop the `.js` suffix (`./common.js` -> `./common`).
//   - PlatformTenantSummaryDtoSchema / PlatformTenantSummaryDto
//     (served by GET /api/v1/platform/tenants as a bare array, permission platform:tenants:read)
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
