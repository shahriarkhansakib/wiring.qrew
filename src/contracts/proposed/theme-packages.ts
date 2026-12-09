// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Per-tenant Theme Package contract (Issue #90).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";

export const ThemeColorModeSchema = z.enum(["auto", "light", "dark"]);
export type ThemeColorMode = z.infer<typeof ThemeColorModeSchema>;

export const ThemeFeatureFlagsSchema = z
  .object({
    allowModeSwitch: z.boolean(),
    allowPresetSwitch: z.boolean(),
    allowSeedBuilder: z.boolean(),
    allowTokenOverrides: z.boolean(),
    allowWorkspaceRules: z.boolean(),
  })
  .strict();

export type ThemeFeatureFlagsDto = z.infer<typeof ThemeFeatureFlagsSchema>;

export const ThemeRuleDtoSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  matchType: z.enum(["workspace", "route-prefix", "route-exact"]),
  pattern: z.string(),
  presetId: z.string(),
  mode: z.enum(["inherit", "auto", "light", "dark"]),
  enabled: z.boolean(),
});

export type ThemeRuleDto = z.infer<typeof ThemeRuleDtoSchema>;

export const ThemePresetDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  description: z.string().optional(),
  builtIn: z.boolean().optional(),
  seed: z.record(z.string(), z.unknown()).optional(),
  tokens: z.record(z.string(), z.unknown()).optional(),
});

export type ThemePresetDto = z.infer<typeof ThemePresetDtoSchema>;

export const ThemePackageParamsSchema = z
  .object({
    tenantId: UuidV7Schema,
  })
  .strict();

export type ThemePackageParams = z.infer<typeof ThemePackageParamsSchema>;

export const TenantThemePackageDtoSchema = z.object({
  tenantId: UuidV7Schema,
  includedBuiltInIds: z.array(z.string().min(1)),
  packagePresets: z.array(ThemePresetDtoSchema),
  defaultPresetId: z.string().min(1).nullable(),
  defaultMode: ThemeColorModeSchema,
  useWorkspaceRules: z.boolean(),
  workspaceRules: z.array(ThemeRuleDtoSchema),
  featureAccessMode: z.enum(["plan-default", "custom"]),
  grantType: z.enum(["permanent", "temporary"]),
  grantExpiresAt: z.string().nullable().optional(),
  grantNote: z.string().max(240).nullable().optional(),
  customFeatures: ThemeFeatureFlagsSchema,
  effectiveFeatures: ThemeFeatureFlagsSchema,
  overrideExpired: z.boolean(),
  updatedAt: z.string(),
});

export type TenantThemePackageDto = z.infer<typeof TenantThemePackageDtoSchema>;

export const UpdateTenantThemePackageRequestSchema = z
  .object({
    includedBuiltInIds: z.array(z.string().min(1)),
    packagePresets: z.array(ThemePresetDtoSchema),
    defaultPresetId: z.string().min(1).nullable(),
    defaultMode: ThemeColorModeSchema,
    useWorkspaceRules: z.boolean(),
    workspaceRules: z.array(ThemeRuleDtoSchema),
    featureAccessMode: z.enum(["plan-default", "custom"]),
    grantType: z.enum(["permanent", "temporary"]),
    grantExpiresAt: z.string().nullable().optional(),
    grantNote: z.string().max(240).nullable().optional(),
    customFeatures: ThemeFeatureFlagsSchema,
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.includedBuiltInIds.length + body.packagePresets.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["includedBuiltInIds"],
        message: "Theme package must include at least one preset",
      });
    }
    if (body.defaultPresetId !== null) {
      const inBundle =
        body.includedBuiltInIds.includes(body.defaultPresetId) ||
        body.packagePresets.some((p) => p.id === body.defaultPresetId);
      if (!inBundle) {
        ctx.addIssue({
          code: "custom",
          path: ["defaultPresetId"],
          message: "Default preset must be included in the package bundle",
        });
      }
    }
    if (body.featureAccessMode === "custom" && body.grantType === "temporary") {
      const expires = (body.grantExpiresAt ?? "").trim();
      if (!expires || Number.isNaN(new Date(expires).getTime())) {
        ctx.addIssue({
          code: "custom",
          path: ["grantExpiresAt"],
          message: "Temporary overrides require a valid expiration date",
        });
      }
    }
  });

export type UpdateTenantThemePackageRequest = z.infer<
  typeof UpdateTenantThemePackageRequestSchema
>;
