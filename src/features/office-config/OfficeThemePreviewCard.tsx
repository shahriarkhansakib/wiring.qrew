"use client";

import React from "react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Stack,
} from "@/components/ui";
import { useTerms } from "@/lib/terms";
import { generatePresetTokens, type ColorModePreference, type ThemePreset } from "@/theme";
import styles from "./OfficeThemeView.module.css";

export type ThemePreviewMode = "light" | "dark";

export function getPresetPreviewVars(
  preset: ThemePreset,
  mode: ThemePreviewMode
) {
  const pair = generatePresetTokens(preset);
  const tokens = pair[mode];
  return {
    canvas: tokens["--bg-canvas"],
    surface: tokens["--bg-surface"],
    border: tokens["--border-default"],
    accent: tokens["--accent-default"],
    onAccent: tokens["--text-on-accent"],
    text: tokens["--text-primary"],
    muted: tokens["--text-secondary"],
  };
}

export function labelForColorMode(mode: ColorModePreference): string {
  if (mode === "light") return "Light";
  if (mode === "dark") return "Dark";
  return "System";
}

export function OfficeThemePreviewCard({
  preset,
  previewMode,
  selectedMode,
  officeName,
  onChangePreviewMode,
}: {
  preset: ThemePreset;
  previewMode: ThemePreviewMode;
  selectedMode: ColorModePreference;
  officeName?: string;
  onChangePreviewMode: (mode: ThemePreviewMode) => void;
}) {
  const t = useTerms();
  const previewColors = getPresetPreviewVars(preset, previewMode);
  return (
    <Card>
      <CardHeader className={styles.cardHeader}>
        <CardTitle>Live preview</CardTitle>
        <CardDescription>
          Previewing <strong>{preset.name}</strong> in{" "}
          {previewMode === "dark" ? "Dark" : "Light"} mode. Changes apply to{" "}
          {officeName || `this ${t.office}`} after you save.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Stack gap="3">
          <div className={styles.actionGroup}>
            <Button
              type="button"
              variant={previewMode === "light" ? "primary" : "secondary"}
              size="sm"
              onClick={() => onChangePreviewMode("light")}
            >
              Light preview
            </Button>
            <Button
              type="button"
              variant={previewMode === "dark" ? "primary" : "secondary"}
              size="sm"
              onClick={() => onChangePreviewMode("dark")}
            >
              Dark preview
            </Button>
          </div>

          <div
            className={styles.previewShell}
            style={{
              "--local-preview-canvas": previewColors.canvas,
              "--local-preview-surface": previewColors.surface,
              "--local-preview-border": previewColors.border,
              "--local-preview-accent": previewColors.accent,
              "--local-preview-on-accent": previewColors.onAccent,
              "--local-preview-text": previewColors.text,
              "--local-preview-muted": previewColors.muted,
            }}
          >
            <div className={styles.previewHeader}>
              <div>
                <p className={styles.previewTitle}>{officeName || `${t.Office} Workspace`}</p>
                <p className={styles.previewSubtitle}>
                  Effective order: personal override → {t.office} default → package default
                </p>
              </div>
              <span className={styles.previewAccentBtn}>Primary action</span>
            </div>
            <div className={styles.previewCards}>
              <div className={styles.previewCard}>
                <span className={styles.previewCardLabel}>Preset</span>
                <span className={styles.previewCardValue}>{preset.name}</span>
              </div>
              <div className={styles.previewCard}>
                <span className={styles.previewCardLabel}>Color mode</span>
                <span className={styles.previewCardValue}>
                  {labelForColorMode(selectedMode)}
                </span>
              </div>
            </div>
          </div>
        </Stack>
      </CardContent>
    </Card>
  );
}
