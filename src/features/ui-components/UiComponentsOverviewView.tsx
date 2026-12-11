"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, Tooltip } from "@/components/ui";
import { QREW_WORKSPACE_PRESETS } from "@/lib/theme-config";
import type { SemanticTokenKey, SemanticTokens, ThemePreset } from "@/theme";
import { ComponentsShowcaseSection } from "./overview/ComponentsShowcaseSection";
import { DedicatedPagesSection } from "./overview/DedicatedPagesSection";
import { FoundationsSection } from "./overview/FoundationsSection";
import { IconsSection } from "./overview/IconsSection";
import { LayoutShowcaseSection } from "./overview/LayoutShowcaseSection";
import { MotionAndSpacingSection } from "./overview/MotionAndSpacingSection";
import { ThemesPreviewSection } from "./overview/ThemesPreviewSection";
import { TokenEditorSection } from "./overview/TokenEditorSection";
import styles from "./overview/overview.module.css";

type TokenOverrideMaps = {
  light: Partial<SemanticTokens>;
  dark: Partial<SemanticTokens>;
};

const EMPTY_OVERRIDES: TokenOverrideMaps = { light: {}, dark: {} };

const JUMP_LINKS = [
  { id: "themes", label: "Themes" },
  { id: "tokens", label: "Tokens" },
  { id: "typography", label: "Type" },
  { id: "radius", label: "Radius" },
  { id: "motion", label: "Motion" },
  { id: "spacing", label: "Spacing" },
  { id: "icons", label: "Icons" },
  { id: "buttons", label: "Buttons" },
  { id: "inputs", label: "Inputs" },
  { id: "cards", label: "Cards" },
  { id: "badges", label: "Badges" },
  { id: "navigation", label: "Navigation" },
  { id: "data", label: "Data" },
  { id: "states", label: "States" },
  { id: "layout", label: "Layout" },
  { id: "table", label: "Table" },
];

export function UiComponentsOverviewView() {
  const { theme, setPersonalMode } = useQrewTheme();
  const { showToast } = useUiFeedback();
  const {
    clearStudioPreview,
    setStudioPreview,
    allPresets,
    activePreset,
    resolvedMode,
    modePreference,
    tokens,
    mounted,
    prefersReducedMotion,
  } = theme;

  const [selectedPresetId, setSelectedPresetId] = useState<string>("");
  const [tokenOverrides, setTokenOverrides] = useState<TokenOverrideMaps>(EMPTY_OVERRIDES);
  const [uiTokenOverrides, setUiTokenOverrides] = useState<Record<string, string>>({});
  const appliedUiKeysRef = useRef<Set<string>>(new Set());

  // Capture non-preview baseline preset ID so edits never compound onto a preview preset
  const [baselinePresetId] = useState<string>(() =>
    theme.studioPreview.active ? "qrew-office-teal" : activePreset.id
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    const prevRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo(0, 0);
    });
    const appliedKeys = appliedUiKeysRef.current;
    return () => {
      window.cancelAnimationFrame(rafId);
      window.history.scrollRestoration = prevRestoration;
      if (typeof document !== "undefined") {
        appliedKeys.forEach((key) => {
          document.documentElement.style.removeProperty(key);
        });
        appliedKeys.clear();
      }
      clearStudioPreview();
    };
  }, [clearStudioPreview]);

  const modifiedCount =
    Object.keys(tokenOverrides.light).length +
    Object.keys(tokenOverrides.dark).length +
    Object.keys(uiTokenOverrides).length;
  const hasActiveChanges = Boolean(selectedPresetId) || modifiedCount > 0;

  const syncPreview = (nextPresetId: string, nextOverrides: TokenOverrideMaps) => {
    const hasOverrides =
      Object.keys(nextOverrides.light).length > 0 || Object.keys(nextOverrides.dark).length > 0;

    if (!nextPresetId && !hasOverrides) {
      clearStudioPreview();
      return;
    }

    const targetId = nextPresetId || baselinePresetId;
    const base =
      allPresets.find((p) => p.id === targetId) ??
      QREW_WORKSPACE_PRESETS.find((p) => p.id === "qrew-office-teal") ??
      allPresets[0];

    if (!base) return;

    const draftPreset: ThemePreset = {
      ...base,
      id: `${base.id}-design-preview`,
      name: `${base.name} (Preview)`,
      overrides: {
        light: { ...base.overrides?.light, ...nextOverrides.light },
        dark: { ...base.overrides?.dark, ...nextOverrides.dark },
      },
    };

    setStudioPreview({ active: true, preset: draftPreset });
  };

  const handlePresetChange = (nextId: string) => {
    setSelectedPresetId(nextId);
    syncPreview(nextId, tokenOverrides);
  };

  const handleTokenChange = (key: SemanticTokenKey, value: string) => {
    const nextOverrides: TokenOverrideMaps = {
      ...tokenOverrides,
      [resolvedMode]: {
        ...tokenOverrides[resolvedMode],
        [key]: value,
      },
    };
    setTokenOverrides(nextOverrides);
    syncPreview(selectedPresetId, nextOverrides);
  };

  const handleTokenReset = (key: SemanticTokenKey) => {
    const nextModeMap = { ...tokenOverrides[resolvedMode] };
    delete nextModeMap[key];
    const nextOverrides: TokenOverrideMaps = {
      ...tokenOverrides,
      [resolvedMode]: nextModeMap,
    };
    setTokenOverrides(nextOverrides);
    syncPreview(selectedPresetId, nextOverrides);
  };

  const handleUiTokenChange = (key: string, value: string) => {
    if (typeof document !== "undefined") {
      document.documentElement.style.setProperty(key, value);
      appliedUiKeysRef.current.add(key);
    }
    setUiTokenOverrides((prev) => ({ ...prev, [key]: value }));
  };

  const handleUiTokenReset = (key: string) => {
    if (typeof document !== "undefined") {
      document.documentElement.style.removeProperty(key);
      appliedUiKeysRef.current.delete(key);
    }
    setUiTokenOverrides((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleUiTokenBatchReset = (keys: string[]) => {
    if (typeof document !== "undefined") {
      keys.forEach((key) => {
        document.documentElement.style.removeProperty(key);
        appliedUiKeysRef.current.delete(key);
      });
    }
    setUiTokenOverrides((prev) => {
      const next = { ...prev };
      keys.forEach((key) => {
        delete next[key];
      });
      return next;
    });
  };

  const handleResetAll = () => {
    if (typeof document !== "undefined") {
      appliedUiKeysRef.current.forEach((key) => {
        document.documentElement.style.removeProperty(key);
      });
      appliedUiKeysRef.current.clear();
    }
    setSelectedPresetId("");
    setTokenOverrides(EMPTY_OVERRIDES);
    setUiTokenOverrides({});
    clearStudioPreview();
    showToast("Reset to workspace theme", "info", 1800);
  };

  const defaultBaselinePreset =
    allPresets.find((p) => p.id === baselinePresetId) ?? allPresets[0];

  return (
    <div className={styles.root}>
      <div className={styles.pageHead}>
        <div className={styles.sectionHeadLeft}>
          <h1 className={styles.pageTitle}>Qrew Design Reference</h1>
          <Tooltip
            content="Live semantic tokens, typography, motion, spacing, and interactive components. Changes apply only to this preview session."
            placement="bottom"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              iconOnly
              className={styles.infoBtn}
              aria-label="About Qrew Design Reference"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4" />
                <path d="M12 8h.01" />
              </svg>
            </Button>
          </Tooltip>
        </div>

        <nav className={styles.jumpNav} aria-label="Page sections">
          {JUMP_LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              className={styles.jumpLink}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(link.id)?.scrollIntoView({
                  behavior: prefersReducedMotion ? "auto" : "smooth",
                  block: "start",
                });
              }}
            >
              {link.label}
            </a>
          ))}
        </nav>
      </div>

      <main className={styles.main}>
        <ThemesPreviewSection
          allPresets={allPresets}
          selectedPresetId={selectedPresetId}
          defaultBaselinePreset={defaultBaselinePreset}
          resolvedMode={resolvedMode}
          modePreference={modePreference}
          mounted={mounted}
          hasActiveChanges={hasActiveChanges}
          modifiedCount={modifiedCount}
          onPresetChange={handlePresetChange}
          onModeChange={setPersonalMode}
          onResetAll={handleResetAll}
        />

        <TokenEditorSection
          tokens={tokens}
          mounted={mounted}
          modeOverrides={tokenOverrides[resolvedMode]}
          onChangeToken={handleTokenChange}
          onResetToken={handleTokenReset}
        />

        <FoundationsSection
          tokens={tokens}
          uiTokenOverrides={uiTokenOverrides}
          onChangeUiToken={handleUiTokenChange}
          onResetUiTokens={handleUiTokenBatchReset}
        />

        <MotionAndSpacingSection
          uiTokenOverrides={uiTokenOverrides}
          onChangeUiToken={handleUiTokenChange}
          onResetUiToken={handleUiTokenReset}
        />

        <IconsSection />

        <ComponentsShowcaseSection />

        <LayoutShowcaseSection />

        <DedicatedPagesSection />
      </main>
    </div>
  );
}
