// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — AccessSnapshot authorization contract (Issue #128).
// Defines GET /api/v1/me/access over the canonical <scope>:<resource>:<action> catalog (#89).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { IsoDateTimeSchema } from "./office-common";
import { PermissionKeySchema } from "./permission-catalog";

export const AccessScopeSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("platform"),
  }),
  z.object({
    type: z.literal("tenant"),
    tenantId: UuidV7Schema,
  }),
  z.object({
    type: z.literal("office"),
    tenantId: UuidV7Schema,
    officeId: UuidV7Schema,
  }),
  z.object({
    type: z.literal("department"),
    tenantId: UuidV7Schema,
    officeId: UuidV7Schema,
    departmentId: UuidV7Schema,
  }),
  z.object({
    type: z.literal("member"),
    tenantId: UuidV7Schema.optional(),
    officeId: UuidV7Schema.optional(),
    userId: UuidV7Schema,
  }),
]);

export type AccessScope = z.infer<typeof AccessScopeSchema>;

export const AccessSubjectSchema = z.object({
  userId: UuidV7Schema,
  email: z.string().email(),
  name: z.string().trim().min(1).max(160),
});

export type AccessSubject = z.infer<typeof AccessSubjectSchema>;

export const AccessGrantSchema = z.object({
  scope: AccessScopeSchema,
  permissions: z.array(PermissionKeySchema),
});

export type AccessGrant = z.infer<typeof AccessGrantSchema>;

export const AccessEntitlementSchema = z.object({
  tenantId: UuidV7Schema,
  planKey: z.string().trim().min(1).max(80),
  features: z.array(z.string().trim().min(1).max(120)),
});

export type AccessEntitlement = z.infer<typeof AccessEntitlementSchema>;

export const AccessSnapshotDtoSchema = z.object({
  catalogVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  subject: AccessSubjectSchema,
  grants: z.array(AccessGrantSchema),
  entitlements: z.array(AccessEntitlementSchema),
  issuedAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema,
});

export type AccessSnapshotDto = z.infer<typeof AccessSnapshotDtoSchema>;

export const AccessCheckReasonSchema = z.enum(["no-grant", "not-entitled", "expired", "loading"]);

export type AccessCheckReason = z.infer<typeof AccessCheckReasonSchema>;

/**
 * Maps feature-gated canonical permission keys to the required subscription plan entitlement
 * name (matching `planFeature` in `src/mocks/permission-catalog-data.ts`).
 */
export const PERMISSION_REQUIRED_FEATURES: Readonly<Record<string, string>> = {
  "tenant:roles:create": "Custom RBAC Role Matrix Builder",
  "tenant:roles:edit": "Custom RBAC Role Matrix Builder",
  "tenant:roles:manage": "Custom RBAC Role Matrix Builder",
  "tenant:roles:delete": "Custom RBAC Role Matrix Builder",
  "office:invoices:author_formulas": "Advanced Dynamic Formula Invoicing",
};
