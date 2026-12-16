"use client";

import { useEffect, useMemo, useState } from "react";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { PLATFORM_SCOPE_ID, getBundledPresetsForPackage } from "@/lib/theme-governance";
import {
  exportThemePresetJson,
  generateModeTokens,
  parseImportedPresetJson,
  type ResolvedMode,
  type RuleMatchType,
  type ThemePreset,
  type ThemeRule,
} from "@/theme";
import { buildSavedPreset, makeEditableClone, type StudioTab } from "./theme-customizer-helpers";
import { useTerms } from "@/lib/terms";

export function useThemeCustomizerState({
  scope,
  targetScopeId,
}: {
  scope: "super-admin" | "personal";
  targetScopeId?: string;
}) {
  const terms = useTerms();
  const isSuperAdmin = scope === "super-admin";
  const effectiveTargetScopeId = targetScopeId || PLATFORM_SCOPE_ID;

  const {
    theme,
    governance,
    personalGlobalMode,
    personalOverride,
    getPackage,
    updatePackage,
    resetPackage,
    savePackagePreset,
    deletePackagePreset,
    duplicatePackagePreset,
    upsertPackageRule,
    deletePackageRule,
    togglePackageRule,
    resetPackageRules,
    setPersonalPreset,
    setPersonalMode,
    savePersonalPreset,
    deletePersonalPreset,
    upsertPersonalRule,
    deletePersonalRule,
    togglePersonalRule,
    setUsePersonalRules,
    resetPersonalOverrides,
  } = useQrewTheme();

  const { showToast, confirmDialog } = useUiFeedback();
  const { pathname, allPresets, activePreset, resolvedMode, matchedRule, clearStudioPreview } =
    theme;

  const targetPackage = useMemo(
    () => (isSuperAdmin ? getPackage(effectiveTargetScopeId) : null),
    [isSuperAdmin, getPackage, effectiveTargetScopeId]
  );

  const features = governance.effectiveFeatures;
  const canSwitchMode = isSuperAdmin ? true : features.allowModeSwitch;
  const canSwitchPreset = isSuperAdmin ? true : features.allowPresetSwitch || features.allowSeedBuilder;
  const canUseSeedBuilder = isSuperAdmin ? true : features.allowSeedBuilder;
  const canEditRawTokens = isSuperAdmin
    ? true
    : features.allowSeedBuilder && features.allowTokenOverrides;
  const canManageRules = isSuperAdmin ? true : features.allowWorkspaceRules;

  const displayedPresets = useMemo(() => {
    if (isSuperAdmin && targetPackage) return getBundledPresetsForPackage(targetPackage);
    const personalCustom = features.allowSeedBuilder ? personalOverride.customPresets : [];
    return [...governance.bundledPresets, ...personalCustom];
  }, [
    isSuperAdmin,
    targetPackage,
    governance.bundledPresets,
    features.allowSeedBuilder,
    personalOverride.customPresets,
  ]);

  const packagePresetIds = useMemo(
    () => new Set(targetPackage?.packagePresets.map((p) => p.id) ?? []),
    [targetPackage]
  );
  const personalPresetIds = useMemo(
    () => new Set(personalOverride.customPresets.map((p) => p.id)),
    [personalOverride.customPresets]
  );

  const displayedRules = useMemo(() => {
    if (isSuperAdmin && targetPackage) return targetPackage.workspaceRules;
    return personalOverride.customRules.length > 0
      ? personalOverride.customRules
      : governance.activePackage.workspaceRules;
  }, [
    isSuperAdmin,
    targetPackage,
    personalOverride.customRules,
    governance.activePackage.workspaceRules,
  ]);

  const [activeTab, setActiveTab] = useState<StudioTab>("presets");
  const [inspectMode, setInspectMode] = useState<ResolvedMode | null>(null);
  const [demoMode, setDemoMode] = useState<ResolvedMode | null>(null);
  const [draftPreset, setDraftPreset] = useState<ThemePreset | null>(null);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

  const effectiveInspectMode: ResolvedMode = inspectMode ?? resolvedMode;
  const defaultDemoMode: ResolvedMode =
    isSuperAdmin && targetPackage && targetPackage.defaultMode !== "auto"
      ? targetPackage.defaultMode
      : resolvedMode;
  const effectiveDemoMode: ResolvedMode = demoMode ?? defaultDemoMode;

  const currentScopeSelectedPreset = useMemo(() => {
    if (isSuperAdmin && targetPackage) {
      const defId = targetPackage.defaultPresetId;
      return (
        (defId && displayedPresets.find((p) => p.id === defId)) ||
        displayedPresets.find((p) => p.id === "qrew-tenant-purple") ||
        displayedPresets[0] ||
        activePreset
      );
    }
    const nonPreviewId = personalOverride.presetId ?? governance.inheritedPresetId;
    return allPresets.find((p) => p.id === nonPreviewId) ?? activePreset;
  }, [
    isSuperAdmin,
    targetPackage,
    displayedPresets,
    allPresets,
    personalOverride.presetId,
    governance.inheritedPresetId,
    activePreset,
  ]);

  const workingPreset: ThemePreset = draftPreset ?? currentScopeSelectedPreset;
  const seedDemoPreset: ThemePreset = useMemo(() => {
    if ((!draftPreset || workingPreset.isBuiltIn) && workingPreset.overrides) {
      return { ...workingPreset, overrides: undefined };
    }
    return workingPreset;
  }, [draftPreset, workingPreset]);

  useEffect(() => {
    clearStudioPreview();
    return () => clearStudioPreview();
  }, [clearStudioPreview]);

  const workingTokens = useMemo(
    () => generateModeTokens(workingPreset, effectiveInspectMode),
    [workingPreset, effectiveInspectMode]
  );
  const demoTokens = useMemo(
    () => generateModeTokens(seedDemoPreset, effectiveDemoMode),
    [seedDemoPreset, effectiveDemoMode]
  );

  const anyRuleEnabled = useMemo(
    () =>
      isSuperAdmin && targetPackage
        ? targetPackage.useWorkspaceRules && displayedRules.some((r) => r.enabled)
        : displayedRules.some((r) => r.enabled),
    [isSuperAdmin, targetPackage, displayedRules]
  );

  const startOrUpdateDraft = (
    mutator: (draft: ThemePreset) => ThemePreset,
    options?: { clearOverrides?: boolean }
  ) => {
    if (!canUseSeedBuilder) return;
    const base = draftPreset ? structuredClone(draftPreset) : makeEditableClone(workingPreset);
    const updated = mutator(base);
    if (options?.clearOverrides) updated.overrides = undefined;
    setDraftPreset(updated);
  };

  const applyPresetSelection = (presetId: string) => {
    if (!canSwitchPreset) return;
    if (draftPreset) setDraftPreset(null);
    clearStudioPreview();
    if (isSuperAdmin) {
      updatePackage(effectiveTargetScopeId, (prev) => ({ ...prev, defaultPresetId: presetId }));
      showToast("Package default preset updated.", "success");
      return;
    }
    setPersonalPreset(presetId);
    showToast("Personal theme preset updated (only for you).", "success");
  };

  const handleSaveDraft = (saveTarget: "update-or-create" | "as-copy") => {
    if (!canUseSeedBuilder || !draftPreset) return;
    const targetPreset = buildSavedPreset({
      draftPreset,
      saveTarget,
      isSuperAdmin,
      packagePresetIds,
      personalPresetIds,
    });

    setDraftPreset(null);
    clearStudioPreview();
    if (isSuperAdmin) {
      savePackagePreset(effectiveTargetScopeId, targetPreset);
      showToast(`Saved "${targetPreset.name}" into this Theme Package.`, "success");
      return;
    }
    savePersonalPreset(targetPreset);
    setPersonalPreset(targetPreset.id);
    showToast(`Saved personal preset "${targetPreset.name}" for your account.`, "success");
  };

  const handleToggleAllRules = (enable: boolean) => {
    if (!canManageRules) return;
    if (isSuperAdmin) {
      updatePackage(effectiveTargetScopeId, (prev) => ({
        ...prev,
        useWorkspaceRules: enable,
        workspaceRules: prev.workspaceRules.map((r) => ({ ...r, enabled: enable })),
      }));
      showToast(
        enable ? "Package workspace rules enabled." : "Workspace rules disabled; using package default.",
        "info"
      );
      return;
    }
    setUsePersonalRules(enable);
    showToast(
      enable ? "Personal workspace rules enabled." : "Personal rules disabled; inheriting package default.",
      "info"
    );
  };

  const handleAddRule = (input: {
    label: string;
    matchType: RuleMatchType;
    pattern: string;
    presetId: string;
  }) => {
    if (!canManageRules) return;
    const pattern = input.pattern.trim();
    if (!pattern) {
      showToast("Enter a workspace slug or route pattern.", "danger");
      return;
    }
    const rule: ThemeRule = {
      id: `rule-${Date.now().toString(36)}`,
      label: input.label.trim() || pattern,
      matchType: input.matchType,
      pattern,
      presetId: input.presetId,
      mode: "inherit",
      enabled: true,
    };
    if (isSuperAdmin) upsertPackageRule(effectiveTargetScopeId, rule);
    else upsertPersonalRule(rule);
    showToast(`Added rule "${rule.label}".`, "success");
  };

  const handleImportJson = () => {
    setImportError(null);
    const parsed = parseImportedPresetJson(importText);
    if (!parsed.ok) {
      setImportError(parsed.error);
      return;
    }
    if (isSuperAdmin) {
      const pkgPreset: ThemePreset = {
        ...parsed.preset,
        id: parsed.preset.id.startsWith("pkg-")
          ? parsed.preset.id
          : `pkg-${parsed.preset.id.replace(/^custom-/, "")}`,
      };
      savePackagePreset(effectiveTargetScopeId, pkgPreset);
      setImportText("");
      showToast(`Imported "${pkgPreset.name}" into this Theme Package.`, "success");
      return;
    }
    savePersonalPreset(parsed.preset);
    setPersonalPreset(parsed.preset.id);
    setImportText("");
    showToast(`Imported personal preset "${parsed.preset.name}".`, "success");
  };

  const handleCopyExportJson = async () => {
    const json = exportThemePresetJson(workingPreset);
    try {
      await navigator.clipboard.writeText(json);
      showToast(`Copied "${workingPreset.name}" preset JSON to clipboard.`, "success");
    } catch {
      setImportText(json);
      showToast("Clipboard unavailable — JSON placed in the editor box below.", "info");
    }
  };

  const handleResetAll = () => {
    confirmDialog({
      title: isSuperAdmin ? "Reset Theme Package" : "Reset Personal Theme Overrides",
      message: isSuperAdmin
        ? "Restore this package's built-in presets, default theme, and permissions back to standard defaults?"
        : `Clear your personal preset, mode, and rule overrides and inherit the ${terms.tenant}'s delivered Theme Package?`,
      confirmText: isSuperAdmin ? "Reset Package" : "Reset to Package Default",
      confirmClass: "btn-danger",
      onConfirm: () => {
        if (isSuperAdmin) {
          resetPackage(effectiveTargetScopeId);
          showToast("Theme Package restored to defaults.", "info");
        } else {
          resetPersonalOverrides();
          showToast("Personal theme overrides cleared.", "info");
        }
      },
    });
  };

  return {
    isSuperAdmin,
    effectiveTargetScopeId,
    pathname,
    activePreset,
    resolvedMode,
    matchedRule,
    governance,
    personalGlobalMode,
    personalOverride,
    targetPackage,
    canSwitchMode,
    canSwitchPreset,
    canUseSeedBuilder,
    canEditRawTokens,
    canManageRules,
    displayedPresets,
    packagePresetIds,
    personalPresetIds,
    displayedRules,
    activeTab,
    setActiveTab,
    effectiveInspectMode,
    setInspectMode,
    effectiveDemoMode,
    setDemoMode,
    draftPreset,
    setDraftPreset,
    workingPreset,
    seedDemoPreset,
    workingTokens,
    demoTokens,
    anyRuleEnabled,
    importText,
    setImportText,
    importError,
    setImportError,
    startOrUpdateDraft,
    applyPresetSelection,
    handleSaveDraft,
    handleToggleAllRules,
    handleAddRule,
    handleImportJson,
    handleCopyExportJson,
    handleResetAll,
    showToast,
    setPersonalMode,
    deletePackagePreset,
    deletePersonalPreset,
    duplicatePackagePreset,
    savePersonalPreset,
    setPersonalPreset,
    resetPackageRules,
    setUsePersonalRules,
    upsertPackageRule,
    upsertPersonalRule,
    togglePackageRule,
    togglePersonalRule,
    deletePackageRule,
    deletePersonalRule,
  };
}
