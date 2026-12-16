"use client";

import React from "react";
import { Button } from "@/components/ui";
import { makeEditableClone } from "./theme-customizer-helpers";
import { ThemeBuilderTab } from "./ThemeBuilderTab";
import styles from "./ThemeCustomizer.module.css";
import { ThemePresetsTab } from "./ThemePresetsTab";
import { ThemeRulesTab } from "./ThemeRulesTab";
import { ThemeTokensTab } from "./ThemeTokensTab";
import { useThemeCustomizerState } from "./useThemeCustomizerState";
import { useTerms } from "@/lib/terms";

export function ThemeCustomizer({
  variant = "page",
  scope = "personal",
  targetScopeId,
}: {
  variant?: "page" | "drawer";
  scope?: "super-admin" | "personal";
  targetScopeId?: string;
}) {
  const terms = useTerms();
  const s = useThemeCustomizerState({ scope, targetScopeId });

  return (
    <div className={styles.themeCustomizer} data-variant={variant}>
      {s.draftPreset ? (
        <div className={styles.previewBar} role="status">
          <div>
            <div className={styles.previewBarTitle}>Unsaved Draft: {s.draftPreset.name}</div>
            <div className={styles.previewBarSub}>
              {s.isSuperAdmin
                ? `Previewed live inside the studio card without changing Qrew or any ${terms.tenant} workspace until saved.`
                : "Previewed live inside the studio card without changing the surrounding UI until saved."}
            </div>
          </div>
          <div className={styles.previewActions}>
            <Button size="sm" variant="secondary" onClick={() => s.setDraftPreset(null)}>
              Discard
            </Button>
            <Button size="sm" variant="secondary" onClick={() => s.handleSaveDraft("as-copy")}>
              Save Copy
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => s.handleSaveDraft("update-or-create")}
            >
              {s.isSuperAdmin ? "Save to Package" : "Save & Apply"}
            </Button>
          </div>
        </div>
      ) : null}

      <div className={styles.tabs} role="tablist" aria-label="Theme Studio Sections">
        {[
          {
            id: "presets" as const,
            label: s.isSuperAdmin ? "Presets" : "Presets & Mode",
            disabled: false,
          },
          { id: "builder" as const, label: "Seed Builder", disabled: !s.canUseSeedBuilder },
          {
            id: "rules" as const,
            label: `Workspace Rules (${s.displayedRules.filter((r) => r.enabled).length})`,
            disabled: !s.canManageRules,
          },
          { id: "tokens" as const, label: "Tokens & Audit", disabled: !s.canEditRawTokens },
        ].map((tab) => (
          <Button
            key={tab.id}
            size="sm"
            variant="ghost"
            role="tab"
            aria-selected={s.activeTab === tab.id}
            className={`${styles.tabBtn}${s.activeTab === tab.id ? ` ${styles.tabBtnActive}` : ""}`}
            disabled={tab.disabled}
            onClick={() => s.setActiveTab(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {s.activeTab === "presets" ? (
        <ThemePresetsTab
          isSuperAdmin={s.isSuperAdmin}
          canSwitchMode={s.canSwitchMode}
          canSwitchPreset={s.canSwitchPreset}
          canUseSeedBuilder={s.canUseSeedBuilder}
          canManageRules={s.canManageRules}
          personalGlobalMode={s.personalGlobalMode}
          inheritedMode={s.governance.inheritedMode}
          displayedPresets={s.displayedPresets}
          packagePresetIds={s.packagePresetIds}
          personalPresetIds={s.personalPresetIds}
          targetDefaultPresetId={s.targetPackage?.defaultPresetId ?? null}
          activePresetId={s.activePreset.id}
          workingPreset={s.workingPreset}
          resolvedMode={s.resolvedMode}
          matchedRuleLabel={s.matchedRule?.label ?? null}
          pathname={s.pathname}
          onSetPersonalMode={(mode, label) => {
            s.setPersonalMode(mode);
            s.showToast(`Color mode set to ${label}.`, "info");
          }}
          onApplyPreset={s.applyPresetSelection}
          onStartDraft={(preset) => {
            s.setDraftPreset(preset);
            s.setActiveTab("builder");
          }}
          onDeletePreset={(preset) => {
            if (s.isSuperAdmin) s.deletePackagePreset(s.effectiveTargetScopeId, preset.id);
            else s.deletePersonalPreset(preset.id);
            s.showToast(`Deleted "${preset.name}".`, "info");
          }}
          onDisablePersonalRules={() => s.handleToggleAllRules(false)}
        />
      ) : null}

      {s.activeTab === "builder" ? (
        <ThemeBuilderTab
          isSuperAdmin={s.isSuperAdmin}
          draftPreset={s.draftPreset}
          workingPreset={s.workingPreset}
          seedDemoPreset={s.seedDemoPreset}
          effectiveDemoMode={s.effectiveDemoMode}
          demoTokens={s.demoTokens}
          onDemoModeChange={s.setDemoMode}
          onDuplicateCurrent={() => {
            if (s.isSuperAdmin) {
              const dup = s.duplicatePackagePreset(s.effectiveTargetScopeId, s.workingPreset.id);
              if (dup) s.showToast(`Added "${dup.name}" to package.`, "success");
            } else {
              const clone = makeEditableClone(s.workingPreset);
              s.savePersonalPreset(clone);
              s.setPersonalPreset(clone.id);
              s.showToast(`Created personal preset "${clone.name}".`, "success");
            }
          }}
          onUpdateDraft={s.startOrUpdateDraft}
          onDiscardDraft={() => s.setDraftPreset(null)}
          onSaveDraft={s.handleSaveDraft}
        />
      ) : null}

      {s.activeTab === "rules" ? (
        <ThemeRulesTab
          isSuperAdmin={s.isSuperAdmin}
          anyRuleEnabled={s.anyRuleEnabled}
          useCustomRules={s.personalOverride.useCustomRules}
          displayedRules={s.displayedRules}
          displayedPresets={s.displayedPresets}
          matchedRuleId={s.matchedRule?.id ?? null}
          workingPresetId={s.workingPreset.id}
          onToggleAllRules={s.handleToggleAllRules}
          onResetRules={() => {
            if (s.isSuperAdmin) {
              s.resetPackageRules(s.effectiveTargetScopeId);
              s.showToast("Restored default workspace rules for this package.", "info");
            } else {
              s.setUsePersonalRules(false);
              s.showToast("Reverted to package workspace defaults.", "info");
            }
          }}
          onUpdateRulePreset={(rule, presetId) => {
            const nextRule = { ...rule, presetId };
            if (s.isSuperAdmin) s.upsertPackageRule(s.effectiveTargetScopeId, nextRule);
            else s.upsertPersonalRule(nextRule);
          }}
          onToggleRule={(ruleId) => {
            if (s.isSuperAdmin) s.togglePackageRule(s.effectiveTargetScopeId, ruleId);
            else s.togglePersonalRule(ruleId);
          }}
          onDeleteRule={(ruleId) => {
            if (s.isSuperAdmin) s.deletePackageRule(s.effectiveTargetScopeId, ruleId);
            else s.deletePersonalRule(ruleId);
          }}
          onAddRule={s.handleAddRule}
        />
      ) : null}

      {s.activeTab === "tokens" ? (
        <ThemeTokensTab
          workingPreset={s.workingPreset}
          workingTokens={s.workingTokens}
          effectiveInspectMode={s.effectiveInspectMode}
          importText={s.importText}
          importError={s.importError}
          onInspectModeChange={s.setInspectMode}
          onUpdateDraft={s.startOrUpdateDraft}
          onImportTextChange={(v) => {
            s.setImportText(v);
            if (s.importError) s.setImportError(null);
          }}
          onCopyExportJson={s.handleCopyExportJson}
          onImportJson={s.handleImportJson}
          onResetAll={s.handleResetAll}
        />
      ) : null}
    </div>
  );
}
