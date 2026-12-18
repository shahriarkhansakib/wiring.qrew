"use client";

import { useCallback } from "react";
import type { OfficeThemeDefault } from "@/lib/office-theme";
import { QREW_ALL_BUILTIN_PRESETS } from "@/lib/theme-config";
import {
  PLATFORM_SCOPE_ID,
  createDefaultThemePackage,
  getBundledPresetsForPackage,
  getDefaultAdminThemeConfig,
  getDefaultPersonalThemeOverride,
  type AdminThemeConfig,
  type PersonalThemeOverride,
  type QrewThemeGovernanceResolution,
  type TenantThemePackage,
} from "@/lib/theme-governance";
import type { Tenant } from "@/lib/types";
import type { ColorModePreference, ThemePreset, ThemeRule } from "@/theme";
import type { ThemeContextValue } from "@/theme/ThemeProvider";

export function useQrewThemeActions({
  theme,
  governance,
  adminConfig,
  tenants,
  commitAdmin,
  commitPersonalGlobalMode,
  commitPersonalScope,
  commitOfficeDefault,
}: {
  theme: ThemeContextValue;
  governance: QrewThemeGovernanceResolution;
  adminConfig: AdminThemeConfig;
  tenants: Tenant[];
  commitAdmin: (updater: (prev: AdminThemeConfig) => AdminThemeConfig) => void;
  commitPersonalGlobalMode: (mode: ColorModePreference | null) => void;
  commitPersonalScope: (
    scopeId: string,
    updater: (prev: PersonalThemeOverride) => PersonalThemeOverride
  ) => void;
  commitOfficeDefault: (
    officeId: string,
    updater: (prev: OfficeThemeDefault) => OfficeThemeDefault | null
  ) => void;
}) {
  const activeScopeId = governance.scopeId;
  const {
    allowPresetSwitch,
    allowSeedBuilder,
    allowModeSwitch,
    allowTokenOverrides,
    allowWorkspaceRules,
  } = governance.effectiveFeatures;

  const setPersonalPreset = useCallback(
    (presetId: string | null) => {
      if (presetId !== null && !allowPresetSwitch && !allowSeedBuilder) return;
      commitPersonalScope(activeScopeId, (prev) => ({
        ...prev,
        presetId,
        useCustomRules: presetId ? false : prev.useCustomRules,
      }));
    },
    [activeScopeId, allowPresetSwitch, allowSeedBuilder, commitPersonalScope]
  );

  const setPersonalMode = useCallback(
    (mode: ColorModePreference | null) => {
      if (mode !== null && !allowModeSwitch) return;
      commitPersonalGlobalMode(mode);
    },
    [allowModeSwitch, commitPersonalGlobalMode]
  );

  const togglePersonalMode = useCallback(() => {
    if (!allowModeSwitch) return;
    const nextMode: ColorModePreference = theme.resolvedMode === "dark" ? "light" : "dark";
    commitPersonalGlobalMode(nextMode);
  }, [allowModeSwitch, theme.resolvedMode, commitPersonalGlobalMode]);

  const savePersonalPreset = useCallback(
    (preset: ThemePreset) => {
      if (!allowSeedBuilder) return;
      const now = new Date().toISOString();
      const safe: ThemePreset = {
        ...preset,
        isBuiltIn: false,
        overrides: allowTokenOverrides ? preset.overrides : undefined,
        createdAt: preset.createdAt || now,
        updatedAt: now,
      };
      commitPersonalScope(activeScopeId, (prev) => {
        const exists = prev.customPresets.some((p) => p.id === safe.id);
        const customPresets = exists
          ? prev.customPresets.map((p) => (p.id === safe.id ? safe : p))
          : [...prev.customPresets, safe];
        return { ...prev, customPresets };
      });
    },
    [activeScopeId, allowSeedBuilder, allowTokenOverrides, commitPersonalScope]
  );

  const deletePersonalPreset = useCallback(
    (presetId: string) => {
      if (!allowSeedBuilder) return;
      commitPersonalScope(activeScopeId, (prev) => ({
        ...prev,
        presetId: prev.presetId === presetId ? null : prev.presetId,
        customPresets: prev.customPresets.filter((p) => p.id !== presetId),
        customRules: prev.customRules.map((r) =>
          r.presetId === presetId ? { ...r, presetId: governance.inheritedPresetId } : r
        ),
      }));
    },
    [activeScopeId, allowSeedBuilder, governance.inheritedPresetId, commitPersonalScope]
  );

  const upsertPersonalRule = useCallback(
    (rule: ThemeRule) => {
      if (!allowWorkspaceRules) return;
      commitPersonalScope(activeScopeId, (prev) => {
        const baseRules =
          prev.customRules.length > 0
            ? prev.customRules
            : governance.activePackage.workspaceRules.map((r) => ({ ...r }));
        const exists = baseRules.some((r) => r.id === rule.id);
        const customRules = exists
          ? baseRules.map((r) => (r.id === rule.id ? rule : r))
          : [...baseRules, rule];
        return { ...prev, customRules, useCustomRules: true };
      });
    },
    [activeScopeId, allowWorkspaceRules, governance.activePackage.workspaceRules, commitPersonalScope]
  );

  const deletePersonalRule = useCallback(
    (ruleId: string) => {
      if (!allowWorkspaceRules) return;
      commitPersonalScope(activeScopeId, (prev) => ({
        ...prev,
        customRules: prev.customRules.filter((r) => r.id !== ruleId),
      }));
    },
    [activeScopeId, allowWorkspaceRules, commitPersonalScope]
  );

  const togglePersonalRule = useCallback(
    (ruleId: string) => {
      if (!allowWorkspaceRules) return;
      commitPersonalScope(activeScopeId, (prev) => ({
        ...prev,
        customRules: prev.customRules.map((r) =>
          r.id === ruleId ? { ...r, enabled: !r.enabled } : r
        ),
        useCustomRules: true,
      }));
    },
    [activeScopeId, allowWorkspaceRules, commitPersonalScope]
  );

  const setUsePersonalRules = useCallback(
    (enabled: boolean) => {
      if (enabled && !allowWorkspaceRules) return;
      commitPersonalScope(activeScopeId, (prev) => ({
        ...prev,
        useCustomRules: enabled,
        customRules:
          enabled && prev.customRules.length === 0
            ? governance.activePackage.workspaceRules.map((r) => ({ ...r }))
            : prev.customRules,
      }));
    },
    [activeScopeId, allowWorkspaceRules, governance.activePackage.workspaceRules, commitPersonalScope]
  );

  const resetPersonalOverrides = useCallback(() => {
    theme.clearStudioPreview();
    commitPersonalGlobalMode(null);
    commitPersonalScope(activeScopeId, () => getDefaultPersonalThemeOverride());
  }, [activeScopeId, theme, commitPersonalGlobalMode, commitPersonalScope]);

  const getPackage = useCallback(
    (scopeId: string): TenantThemePackage => {
      const tenant = tenants.find((t) => t.id === scopeId);
      return adminConfig.packages[scopeId] ?? createDefaultThemePackage(scopeId, tenant?.plan);
    },
    [adminConfig.packages, tenants]
  );

  const updatePackage = useCallback(
    (scopeId: string, updater: (prev: TenantThemePackage) => TenantThemePackage) => {
      const tenant = tenants.find((t) => t.id === scopeId);
      commitAdmin((prev) => {
        const existing =
          prev.packages[scopeId] ?? createDefaultThemePackage(scopeId, tenant?.plan);
        return { ...prev, packages: { ...prev.packages, [scopeId]: updater(existing) } };
      });
    },
    [tenants, commitAdmin]
  );

  const resetPackage = useCallback(
    (scopeId: string) => {
      commitAdmin((prev) => {
        const nextPackages = { ...prev.packages };
        if (scopeId === PLATFORM_SCOPE_ID) {
          nextPackages[PLATFORM_SCOPE_ID] = createDefaultThemePackage(PLATFORM_SCOPE_ID);
        } else {
          delete nextPackages[scopeId];
        }
        return { ...prev, packages: nextPackages };
      });
    },
    [commitAdmin]
  );

  const togglePackageBuiltIn = useCallback(
    (scopeId: string, presetId: string) => {
      updatePackage(scopeId, (prev) => {
        const exists = prev.includedBuiltInIds.includes(presetId);
        if (exists && prev.includedBuiltInIds.length <= 1 && prev.packagePresets.length === 0) {
          return prev;
        }
        const includedBuiltInIds = exists
          ? prev.includedBuiltInIds.filter((id) => id !== presetId)
          : [...prev.includedBuiltInIds, presetId];
        const bundledAfter = [
          ...QREW_ALL_BUILTIN_PRESETS.filter((p) => includedBuiltInIds.includes(p.id)),
          ...prev.packagePresets,
        ];
        const fallbackId = bundledAfter[0]?.id ?? null;
        const defaultPresetId =
          prev.defaultPresetId && bundledAfter.some((p) => p.id === prev.defaultPresetId)
            ? prev.defaultPresetId
            : exists && prev.defaultPresetId === presetId
              ? fallbackId
              : prev.defaultPresetId;
        return { ...prev, includedBuiltInIds, defaultPresetId };
      });
    },
    [updatePackage]
  );

  const savePackagePreset = useCallback(
    (scopeId: string, preset: ThemePreset) => {
      const now = new Date().toISOString();
      const safe: ThemePreset = {
        ...preset,
        isBuiltIn: false,
        createdAt: preset.createdAt || now,
        updatedAt: now,
      };
      updatePackage(scopeId, (prev) => {
        const exists = prev.packagePresets.some((p) => p.id === safe.id);
        const packagePresets = exists
          ? prev.packagePresets.map((p) => (p.id === safe.id ? safe : p))
          : [...prev.packagePresets, safe];
        return { ...prev, packagePresets };
      });
    },
    [updatePackage]
  );

  const deletePackagePreset = useCallback(
    (scopeId: string, presetId: string) => {
      updatePackage(scopeId, (prev) => {
        const packagePresets = prev.packagePresets.filter((p) => p.id !== presetId);
        const nextPkg = { ...prev, packagePresets };
        const fallbackId = getBundledPresetsForPackage(nextPkg)[0]?.id ?? "qrew-platform-blue";
        return {
          ...nextPkg,
          defaultPresetId: prev.defaultPresetId === presetId ? null : prev.defaultPresetId,
          workspaceRules: prev.workspaceRules.map((r) =>
            r.presetId === presetId ? { ...r, presetId: fallbackId } : r
          ),
        };
      });
    },
    [updatePackage]
  );

  const duplicatePackagePreset = useCallback(
    (scopeId: string, presetId: string, customName?: string): ThemePreset | null => {
      const pkg = getPackage(scopeId);
      const source = [...QREW_ALL_BUILTIN_PRESETS, ...pkg.packagePresets].find(
        (p) => p.id === presetId
      );
      if (!source) return null;
      const now = new Date().toISOString();
      const copy: ThemePreset = {
        ...structuredClone(source),
        id: `pkg-${scopeId.replace(/[^a-z0-9]/gi, "").slice(0, 10)}-${Date.now().toString(36)}`,
        name: customName?.trim() || `${source.name} Custom`,
        isBuiltIn: false,
        basedOnId: source.id,
        overrides: source.isBuiltIn ? undefined : source.overrides,
        createdAt: now,
        updatedAt: now,
      };
      savePackagePreset(scopeId, copy);
      return copy;
    },
    [getPackage, savePackagePreset]
  );

  const upsertPackageRule = useCallback(
    (scopeId: string, rule: ThemeRule) => {
      updatePackage(scopeId, (prev) => {
        const exists = prev.workspaceRules.some((r) => r.id === rule.id);
        const workspaceRules = exists
          ? prev.workspaceRules.map((r) => (r.id === rule.id ? rule : r))
          : [...prev.workspaceRules, rule];
        return { ...prev, useWorkspaceRules: true, workspaceRules };
      });
    },
    [updatePackage]
  );

  const deletePackageRule = useCallback(
    (scopeId: string, ruleId: string) => {
      updatePackage(scopeId, (prev) => ({
        ...prev,
        workspaceRules: prev.workspaceRules.filter((r) => r.id !== ruleId),
      }));
    },
    [updatePackage]
  );

  const togglePackageRule = useCallback(
    (scopeId: string, ruleId: string) => {
      updatePackage(scopeId, (prev) => ({
        ...prev,
        workspaceRules: prev.workspaceRules.map((r) =>
          r.id === ruleId ? { ...r, enabled: !r.enabled } : r
        ),
      }));
    },
    [updatePackage]
  );

  const resetPackageRules = useCallback(
    (scopeId: string) => {
      const tenant = tenants.find((t) => t.id === scopeId);
      const defaults = createDefaultThemePackage(scopeId, tenant?.plan);
      updatePackage(scopeId, (prev) => ({
        ...prev,
        useWorkspaceRules: defaults.useWorkspaceRules,
        workspaceRules: defaults.workspaceRules,
      }));
    },
    [tenants, updatePackage]
  );

  const resetAllPackages = useCallback(() => {
    theme.clearStudioPreview();
    commitAdmin(() => getDefaultAdminThemeConfig());
  }, [theme, commitAdmin]);

  const setOfficeThemeDefault = useCallback(
    (officeId: string, next: OfficeThemeDefault) => {
      commitOfficeDefault(officeId, () => next);
    },
    [commitOfficeDefault]
  );

  const resetOfficeThemeDefault = useCallback(
    (officeId: string) => {
      commitOfficeDefault(officeId, () => null);
    },
    [commitOfficeDefault]
  );

  return {
    setOfficeThemeDefault,
    resetOfficeThemeDefault,
    setPersonalPreset,
    setPersonalMode,
    togglePersonalMode,
    savePersonalPreset,
    deletePersonalPreset,
    upsertPersonalRule,
    deletePersonalRule,
    togglePersonalRule,
    setUsePersonalRules,
    resetPersonalOverrides,
    getPackage,
    updatePackage,
    resetPackage,
    togglePackageBuiltIn,
    savePackagePreset,
    deletePackagePreset,
    duplicatePackagePreset,
    upsertPackageRule,
    deletePackageRule,
    togglePackageRule,
    resetPackageRules,
    resetAllPackages,
  };
}
