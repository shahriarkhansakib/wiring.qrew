// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/qrew1 packages/contracts/src/tenancy.ts
// Commit: ad5229128717f59f8e0faf47c1138816d75e251e
// Subset: only the exports listed below, each copied verbatim. The one change from the
// source: relative imports drop the `.js` suffix (`./common.js` -> `./common`).
//   - OfficeDtoSchema / OfficeDto
import { z } from 'zod';
import { UuidV7Schema } from './common';

export const OfficeDtoSchema = z.object({
  id: UuidV7Schema,
  tenantId: UuidV7Schema,
  name: z.string(),
  slug: z.string(),
  status: z.enum(['active', 'archived']),
  createdAt: z.string(),
});

export type OfficeDto = z.infer<typeof OfficeDtoSchema>;
