// @upstream shahriarkhansakib/Qrew#149
// PROPOSED ADDITIONS TO qrew1 — Platform tenant domains, email sender, and brand routes (ADR-0012 §3).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { HostnameSchema, TenantBrandDtoSchema } from "../qrew1/client-domains";
import { UuidV7Schema } from "../qrew1/common";

export const PLATFORM_DOMAIN_ERROR_CODES = {
  hostnameTaken: "DOMAIN_HOSTNAME_TAKEN",
  domainNotFound: "DOMAIN_NOT_FOUND",
  domainNotActive: "DOMAIN_NOT_ACTIVE",
  domainAlreadyRemoved: "DOMAIN_ALREADY_REMOVED",
  emailSenderNotConfigured: "EMAIL_SENDER_NOT_CONFIGURED",
  tenantNotFound: "TENANT_NOT_FOUND",
  validationError: "VALIDATION_ERROR",
  forbidden: "FORBIDDEN",
} as const;

export const DomainLifecycleStatusSchema = z.enum(["pending", "active", "removed"]);
export type DomainLifecycleStatus = z.infer<typeof DomainLifecycleStatusSchema>;

export const VerificationRecordStatusSchema = z.enum(["pending", "verified", "failing"]);
export type VerificationRecordStatus = z.infer<typeof VerificationRecordStatusSchema>;

export const DomainRecordCategorySchema = z.enum(["dns", "certificate", "email"]);
export type DomainRecordCategory = z.infer<typeof DomainRecordCategorySchema>;

export const DomainDnsRecordDtoSchema = z
  .object({
    id: z.string().min(1),
    category: DomainRecordCategorySchema,
    recordType: z.enum(["CNAME", "TXT"]),
    host: z.string().min(1),
    value: z.string().min(1),
    status: VerificationRecordStatusSchema,
    lastCheckedAt: z.string().nullable(),
    errorMessage: z.string().nullable(),
  })
  .strict();

export type DomainDnsRecordDto = z.infer<typeof DomainDnsRecordDtoSchema>;

export const PlatformTenantDomainDtoSchema = z
  .object({
    id: UuidV7Schema,
    tenantId: UuidV7Schema,
    hostname: z.string().min(1),
    status: DomainLifecycleStatusSchema,
    isPrimary: z.boolean(),
    records: z.array(DomainDnsRecordDtoSchema),
    lastCheckedAt: z.string().nullable(),
    lastRecheckFailed: z.boolean(),
    lastRecheckError: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .strict();

export type PlatformTenantDomainDto = z.infer<typeof PlatformTenantDomainDtoSchema>;

export const EmailSenderStatusSchema = z.enum([
  "unconfigured",
  "pending",
  "verified",
  "failing",
]);
export type EmailSenderStatus = z.infer<typeof EmailSenderStatusSchema>;

export const PlatformEmailSenderDtoSchema = z
  .object({
    domain: z.string().nullable(),
    fromAddress: z.string().nullable(),
    status: EmailSenderStatusSchema,
    records: z.array(DomainDnsRecordDtoSchema),
    lastCheckedAt: z.string().nullable(),
  })
  .strict();

export type PlatformEmailSenderDto = z.infer<typeof PlatformEmailSenderDtoSchema>;

export const TenantInviteReadinessDtoSchema = z
  .object({
    hasActiveDomain: z.boolean(),
    emailVerified: z.boolean(),
    ready: z.boolean(),
  })
  .strict();

export type TenantInviteReadinessDto = z.infer<typeof TenantInviteReadinessDtoSchema>;

export const PlatformTenantDomainsResponseSchema = z
  .object({
    domains: z.array(PlatformTenantDomainDtoSchema),
    emailSender: PlatformEmailSenderDtoSchema,
    brand: TenantBrandDtoSchema,
    inviteReadiness: TenantInviteReadinessDtoSchema,
  })
  .strict();

export type PlatformTenantDomainsResponse = z.infer<typeof PlatformTenantDomainsResponseSchema>;

export const AddPlatformTenantDomainRequestSchema = z
  .object({
    hostname: HostnameSchema,
  })
  .strict();

export type AddPlatformTenantDomainRequest = z.infer<typeof AddPlatformTenantDomainRequestSchema>;

export const AddPlatformEmailSenderRequestSchema = z
  .object({
    domain: HostnameSchema,
  })
  .strict();

export type AddPlatformEmailSenderRequest = z.infer<typeof AddPlatformEmailSenderRequestSchema>;

export const PlatformTenantDomainTenantParamsSchema = z
  .object({
    tenantId: UuidV7Schema,
  })
  .strict();

export const PlatformTenantDomainItemParamsSchema = z
  .object({
    tenantId: UuidV7Schema,
    domainId: UuidV7Schema,
  })
  .strict();
