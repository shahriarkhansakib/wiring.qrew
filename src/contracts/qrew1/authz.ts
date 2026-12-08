// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/qrew1 packages/contracts/src/authz.ts
// Commit: ad5229128717f59f8e0faf47c1138816d75e251e
// Subset: only the exports listed below, each copied verbatim. The one change from the
// source: relative imports drop the `.js` suffix (`./common.js` -> `./common`).
//   - AuditScopeTypeSchema / AuditScopeType
//   - AuditLogDtoSchema / AuditLogDto
//   - AuditLogQuerySchema / AuditLogQuery
import { z } from 'zod';
import { UuidV7Schema } from './common';

export const AuditScopeTypeSchema = z.enum(['authn', 'platform', 'tenant', 'office']);
export type AuditScopeType = z.infer<typeof AuditScopeTypeSchema>;

export const AuditLogDtoSchema = z.object({
  id: UuidV7Schema,
  actorUserId: UuidV7Schema.nullable(),
  actorEmail: z.string().nullable(),
  actorName: z.string().nullable(),
  tenantId: UuidV7Schema.nullable(),
  officeId: UuidV7Schema.nullable(),
  scopeType: AuditScopeTypeSchema,
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});

export type AuditLogDto = z.infer<typeof AuditLogDtoSchema>;

export const AuditLogQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  action: z.string().trim().max(120).optional(),
  scopeType: AuditScopeTypeSchema.optional(),
});

export type AuditLogQuery = z.infer<typeof AuditLogQuerySchema>;
