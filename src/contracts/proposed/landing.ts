// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Public Platform & Tenant Landing API (Issue #84).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { SlugSchema, TenantPortalSummaryDtoSchema } from "../qrew1/tenancy";
import { ThemeColorModeSchema } from "./theme-packages";

export const LandingHighlightDtoSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    subtitle: z.string().trim().min(1).max(160),
  })
  .strict();

export type LandingHighlightDto = z.infer<typeof LandingHighlightDtoSchema>;

/** `GET /api/v1/landing/platform` — Public Qrew platform landing content. */
export const PlatformLandingDtoSchema = z
  .object({
    brandName: z.string().trim().min(1).max(80),
    domain: z.string().trim().min(1).max(120),
    heroTitle: z.string().trim().min(1).max(200),
    highlights: z.array(LandingHighlightDtoSchema),
  })
  .strict();

export type PlatformLandingDto = z.infer<typeof PlatformLandingDtoSchema>;

/** Public subset of a tenant's delivered Theme Package used on `/tenant-landing/[tenantSlug]`. */
export const TenantLandingBrandingDtoSchema = z
  .object({
    defaultPresetId: z.string().min(1).nullable(),
    defaultMode: ThemeColorModeSchema,
    allowModeSwitch: z.boolean(),
  })
  .strict();

export type TenantLandingBrandingDto = z.infer<typeof TenantLandingBrandingDtoSchema>;

export const TenantLandingLinksDtoSchema = z
  .object({
    adminPanelHref: z.string().min(1),
    officesHref: z.string().min(1),
    staffWorkspaceHref: z.string().min(1),
    signInHref: z.string().min(1),
    signUpHref: z.string().min(1),
  })
  .strict();

export type TenantLandingLinksDto = z.infer<typeof TenantLandingLinksDtoSchema>;

/**
 * `GET /api/v1/landing/tenants/{tenantSlug}` — Public tenant landing payload.
 * Extends qrew1's `TenantPortalSummaryDtoSchema` additively with public domain,
 * counts, delivered Theme Package branding flags, and workspace links.
 */
export const TenantLandingDtoSchema = TenantPortalSummaryDtoSchema.extend({
  domain: z.string().trim().min(1).max(120),
  lifecycleStatus: z.string().trim().min(1).max(40),
  officeCount: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
  branding: TenantLandingBrandingDtoSchema,
  links: TenantLandingLinksDtoSchema,
});

export type TenantLandingDto = z.infer<typeof TenantLandingDtoSchema>;

/** Route params for `GET /api/v1/landing/tenants/{tenantSlug}`. */
export const TenantLandingSlugParamsSchema = z
  .object({
    tenantSlug: SlugSchema,
  })
  .strict();

export type TenantLandingSlugParams = z.infer<typeof TenantLandingSlugParamsSchema>;
