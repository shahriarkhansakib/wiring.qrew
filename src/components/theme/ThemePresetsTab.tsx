"use client";

import React from "react";
import { Button } from "@/components/ui";
import { generateModeTokens, type ColorModePreference, type ResolvedMode, type ThemePreset } from "@/theme";
import { makeEditableClone } from "./theme-customizer-helpers";
import styles from "./ThemeCustomizer.module.css";
import { useTerms } from "@/lib/terms";

const MODE_CHOICES = [
  { value: "auto", label: "System", sub: "Follows OS light/dark" },
  { value: "light", label: "Light", sub: "Crisp daylight surfaces" },
  { value: "dark", label: "Dark", sub: "Low-glare dark surfaces" },
] as const;

export function ThemePresetsTab({
  isSuperAdmin,
  canSwitchMode,
  canSwitchPreset,
  canUseSeedBuilder,
  canManageRules,
  personalGlobalMode,
  inheritedMode,
  displayedPresets,
  packagePresetIds,
  personalPresetIds,
  targetDefaultPresetId,
  activePresetId,
  workingPreset,
  resolvedMode,
  matchedRuleLabel,
  pathname,
  onSetPersonalMode,
  onApplyPreset,
  onStartDraft,
  onDeletePreset,
  onDisablePersonalRules,
}: {
  isSuperAdmin: boolean;
  canSwitchMode: boolean;
  canSwitchPreset: boolean;
  canUseSeedBuilder: boolean;
  canManageRules: boolean;
  personalGlobalMode: ColorModePreference | null;
  inheritedMode: ColorModePreference;
  displayedPresets: ThemePreset[];
  packagePresetIds: Set<string>;
  personalPresetIds: Set<string>;
  targetDefaultPresetId: string | null;
  activePresetId: string;
  workingPreset: ThemePreset;
  resolvedMode: ResolvedMode;
  matchedRuleLabel: string | null;
  pathname: string;
  onSetPersonalMode: (mode: ColorModePreference, label: string) => void;
  onApplyPreset: (presetId: string) => void;
  onStartDraft: (preset: ThemePreset) => void;
  onDeletePreset: (preset: ThemePreset) => void;
  onDisablePersonalRules: () => void;
}) {
  const terms = useTerms();
  return (
    <div className={styles.section}>
      {!isSuperAdmin ? (
        <>
          <div className={styles.sectionHead}>
            <div>
              <h3 className={styles.sectionTitle}>Color Mode</h3>
              <p className={styles.sectionDesc}>
                Choose System, Light, or Dark appearance for your own view.
              </p>
            </div>
          </div>

          <div className={styles.modeRow}>
            {MODE_CHOICES.map((opt) => {
              const isActive = (personalGlobalMode ?? inheritedMode) === opt.value;
              return (
                <Button
                  key={opt.value}
                  variant="ghost"
                  className={`${styles.choiceCard}${isActive ? ` ${styles.choiceCardActive}` : ""}`}
                  disabled={!canSwitchMode}
                  onClick={() => onSetPersonalMode(opt.value, opt.label)}
                >
                  <span className={styles.choiceTitle}>{opt.label}</span>
                  <span className={styles.choiceSub}>{opt.sub}</span>
                </Button>
              );
            })}
          </div>
        </>
      ) : null}

      <div className={styles.sectionHead}>
        <div>
          <h3 className={styles.sectionTitle}>
            {isSuperAdmin
              ? `Package Presets (${displayedPresets.length})`
              : `Available Presets (${displayedPresets.length})`}
          </h3>
          <p className={styles.sectionDesc}>
            {isSuperAdmin
              ? "Craft custom presets for this package or select which bundled preset is the default."
              : canSwitchPreset
                ? `Select a preset from your ${terms.tenant}'s Theme Package to apply only for your own view.`
                : `Preset switching is currently locked by ${terms.tenant} customization permissions.`}
          </p>
        </div>
        {canUseSeedBuilder ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onStartDraft(makeEditableClone(workingPreset))}
          >
            + {isSuperAdmin ? "Craft Custom Preset" : "Customize Personal Preset"}
          </Button>
        ) : null}
      </div>

      {!isSuperAdmin && matchedRuleLabel && canManageRules ? (
        <div className={styles.ruleNotice}>
          <span>
            Active route <code>{pathname}</code> matches rule <strong>{matchedRuleLabel}</strong>.
          </span>
          <Button size="sm" variant="secondary" onClick={onDisablePersonalRules}>
            Disable Personal Rules
          </Button>
        </div>
      ) : null}

      <div className={styles.presetGrid}>
        {displayedPresets.map((preset) => {
          const previewTokens = generateModeTokens(preset, resolvedMode);
          const isCurrent = isSuperAdmin
            ? targetDefaultPresetId === preset.id
            : activePresetId === preset.id;
          const isPackageCustom = packagePresetIds.has(preset.id);
          const isPersonal = personalPresetIds.has(preset.id);
          const canDeleteThis =
            canUseSeedBuilder &&
            ((isSuperAdmin && isPackageCustom) || (!isSuperAdmin && isPersonal));

          return (
            <div
              key={preset.id}
              className={`${styles.presetCard}${isCurrent ? ` ${styles.presetCardActive}` : ""}`}
            >
              <div
                role="button"
                tabIndex={canSwitchPreset ? 0 : -1}
                className={styles.presetPreview}
                style={{
                  "--local-bg": previewTokens["--bg-canvas"],
                  "--local-border": previewTokens["--border-default"],
                  "--local-surface": previewTokens["--bg-surface"],
                  "--local-accent": previewTokens["--accent-default"],
                }}
                onClick={() => onApplyPreset(preset.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onApplyPreset(preset.id);
                  }
                }}
              >
                <div className={styles.presetPreviewTop}>
                  <span className={styles.presetPreviewBar} />
                  <span className={styles.presetPreviewDot} />
                </div>
                <div className={styles.presetPreviewLines}>
                  <div
                    className={styles.presetPreviewLine}
                    style={{ "--local-width": "75%" }}
                  />
                  <div
                    className={styles.presetPreviewLine}
                    style={{ "--local-width": "52%" }}
                  />
                </div>
              </div>

              <div className={styles.presetMeta}>
                <div className={styles.presetNameRow}>
                  <span className={styles.presetName}>{preset.name}</span>
                  <span className={styles.presetBadge}>
                    {preset.isBuiltIn ? "Built-in" : isPackageCustom ? "Package" : "Personal"}
                  </span>
                </div>
                <div className={styles.presetDesc}>{preset.description}</div>
              </div>

              <div className={styles.presetActions}>
                <Button
                  size="sm"
                  variant={isCurrent ? "primary" : "secondary"}
                  disabled={!canSwitchPreset}
                  onClick={() => onApplyPreset(preset.id)}
                >
                  {isSuperAdmin
                    ? targetDefaultPresetId === preset.id
                      ? "Package Default"
                      : "Set Default"
                    : isCurrent
                      ? "Active"
                      : "Apply"}
                </Button>
                {canUseSeedBuilder ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const editable =
                        (isSuperAdmin && isPackageCustom) || (!isSuperAdmin && isPersonal)
                          ? structuredClone(preset)
                          : makeEditableClone(preset);
                      onStartDraft(editable);
                    }}
                  >
                    Edit
                  </Button>
                ) : null}
                {canDeleteThis ? (
                  <Button size="sm" variant="danger" onClick={() => onDeletePreset(preset)}>
                    Delete
                  </Button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
