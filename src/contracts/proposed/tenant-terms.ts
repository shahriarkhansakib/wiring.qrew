// @upstream pending
// Mock-only proposed contract for Tenant/Office/Member domain vocabulary overrides.
// Not part of Qrew #94 / PR #97 (which governs per-module labels and module config).
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";

export const TenantVocabularyWordSchema = z.string().trim().min(1).max(60);

export const TenantVocabularyInputSchema = z.strictObject({
  tenant: TenantVocabularyWordSchema.optional(),
  tenants: TenantVocabularyWordSchema.optional(),
  office: TenantVocabularyWordSchema.optional(),
  offices: TenantVocabularyWordSchema.optional(),
  member: TenantVocabularyWordSchema.optional(),
  members: TenantVocabularyWordSchema.optional(),
});
export type TenantVocabularyInput = z.infer<typeof TenantVocabularyInputSchema>;

export const ResolvedTenantVocabularySchema = z.object({
  tenant: z.string(),
  tenants: z.string(),
  office: z.string(),
  offices: z.string(),
  member: z.string(),
  members: z.string(),
});
export type ResolvedTenantVocabulary = z.infer<typeof ResolvedTenantVocabularySchema>;

export const TenantVocabularyDtoSchema = z.object({
  tenantId: UuidV7Schema,
  terms: TenantVocabularyInputSchema,
  effectiveTerms: ResolvedTenantVocabularySchema,
  version: z.number().int().min(0),
  updatedAt: z.string().nullable(),
  updatedBy: UuidV7Schema.nullable(),
});
export type TenantVocabularyDto = z.infer<typeof TenantVocabularyDtoSchema>;

export const UpdateTenantVocabularyRequestSchema = z.strictObject({
  expectedVersion: z.number().int().min(0),
  terms: TenantVocabularyInputSchema,
});
export type UpdateTenantVocabularyRequest = z.infer<typeof UpdateTenantVocabularyRequestSchema>;
