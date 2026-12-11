"use client";

import React from "react";
import { Button } from "@/components/ui";
import {
  seedToHex,
  type ColorModePreference,
  type ThemePreset,
} from "@/theme";
import { SectionHeading } from "./SectionHeading";
import styles from "./overview.module.css";

interface ThemesPreviewSectionProps {
  allPresets: ThemePreset[];
  selectedPresetId: string;
  defaultBaselinePreset: ThemePreset | undefined;
  resolvedMode: "light" | "dark";
  modePreference: ColorModePreference;
  mounted: boolean;
  hasActiveChanges: boolean;
  modifiedCount: number;
  onPresetChange: (nextId: string) => void;
  onModeChange: (mode: ColorModePreference) => void;
  onResetAll: () => void;
}

const MODE_OPTIONS: Array<{ value: ColorModePreference; label: string }> = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "auto", label: "System" },
];

function getPresetAccentDot(preset: ThemePreset, mode: "light" | "dark"): string {
  return (
    preset.overrides?.[mode]?.["--accent-default"] ??
    seedToHex(preset.seeds.accent.hue, preset.seeds.accent.chroma)
  );
}

function getShortPresetLabel(name: string): string {
  return name.replace(/^Qrew\s+/i, "");
}

export function ThemesPreviewSection({
  allPresets,
  selectedPresetId,
  defaultBaselinePreset,
  resolvedMode,
  modePreference,
  mounted,
  hasActiveChanges,
  modifiedCount,
  onPresetChange,
  onModeChange,
  onResetAll,
}: ThemesPreviewSectionProps) {
  return (
    <section id="themes" className={styles.section} aria-labelledby="themes-heading">
      <SectionHeading
        id="themes-heading"
        title="Themes"
        info="Preview Qrew workspace and library presets or switch color mode for this session."
      />

      <div className={styles.presetBar} aria-label="Theme preview controls">
        <div className={styles.presetStrip} role="group" aria-label="Theme presets">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={selectedPresetId === ""}
            className={`${styles.presetPill} ${selectedPresetId === "" ? styles.presetPillActive : ""}`.trim()}
            onClick={() => onPresetChange("")}
          >
            {defaultBaselinePreset ? (
              <span
                className={styles.presetDot}
                suppressHydrationWarning
                style={{
                  "--local-dot-bg":
                    selectedPresetId === ""
                      ? "var(--accent-default)"
                      : getPresetAccentDot(defaultBaselinePreset, resolvedMode),
                }}
                aria-hidden="true"
              />
            ) : null}
            <span>Default</span>
          </Button>

          {allPresets.map((preset) => {
            const isActive = selectedPresetId === preset.id;
            return (
              <Button
                key={preset.id}
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={isActive}
                className={`${styles.presetPill} ${isActive ? styles.presetPillActive : ""}`.trim()}
                onClick={() => onPresetChange(preset.id)}
                title={preset.description}
              >
                <span
                  className={styles.presetDot}
                  suppressHydrationWarning
                  style={{ "--local-dot-bg": getPresetAccentDot(preset, resolvedMode) }}
                  aria-hidden="true"
                />
                <span>{getShortPresetLabel(preset.name)}</span>
              </Button>
            );
          })}
        </div>

        <div className={styles.presetRight}>
          <div className={styles.modeGroup} role="group" aria-label="Color mode">
            {MODE_OPTIONS.map((opt) => {
              const isActive = mounted && modePreference === opt.value;
              return (
                <Button
                  key={opt.value}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={isActive}
                  className={`${styles.modeBtn} ${isActive ? styles.modeBtnActive : ""}`.trim()}
                  onClick={() => onModeChange(opt.value)}
                >
                  {opt.label}
                </Button>
              );
            })}
          </div>

          <Button
            variant="ghost"
            size="sm"
            className={`${styles.resetBtn} ${!hasActiveChanges ? styles.resetBtnHidden : ""}`.trim()}
            tabIndex={hasActiveChanges ? undefined : -1}
            aria-hidden={!hasActiveChanges || undefined}
            onClick={onResetAll}
          >
            Reset{modifiedCount > 0 ? ` (${modifiedCount})` : ""}
          </Button>
        </div>
      </div>
    </section>
  );
}
