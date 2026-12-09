"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, Tooltip } from "@/components/ui";
import { QREW_WORKSPACE_PRESETS } from "@/lib/theme-config";
import {
  seedToHex,
  type ColorModePreference,
  type SemanticTokenKey,
  type SemanticTokens,
  type ThemePreset,
} from "@/theme";
import { ComponentsShowcaseSection } from "./overview/ComponentsShowcaseSection";
import { DedicatedPagesSection } from "./overview/DedicatedPagesSection";
import { FoundationsSection } from "./overview/FoundationsSection";
import { IconsSection } from "./overview/IconsSection";
import { LayoutShowcaseSection } from "./overview/LayoutShowcaseSection";
import { MotionAndSpacingSection } from "./overview/MotionAndSpacingSection";
import { SectionHeading } from "./overview/SectionHeading";
import { TokenEditorSection } from "./overview/TokenEditorSection";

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

function getPresetAccentDot(preset: ThemePreset, mode: "light" | "dark"): string {
  return (
    preset.overrides?.[mode]?.["--accent-default"] ??
    seedToHex(preset.seeds.accent.hue, preset.seeds.accent.chroma)
  );
}

function getShortPresetLabel(name: string): string {
  return name.replace(/^Qrew\s+/i, "");
}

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

  const modeOptions: Array<{ value: ColorModePreference; label: string }> = [
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
    { value: "auto", label: "System" },
  ];

  const defaultBaselinePreset =
    allPresets.find((p) => p.id === baselinePresetId) ?? allPresets[0];

  return (
    <div className="design-ref-root">
      <div className="design-ref-page-head">
        <div className="design-section-head-left">
          <h1 className="design-ref-page-title">Qrew Design Reference</h1>
          <Tooltip
            content="Live semantic tokens, typography, motion, spacing, and interactive components. Changes apply only to this preview session."
            placement="bottom"
          >
            <button
              type="button"
              className="design-info-btn"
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
            </button>
          </Tooltip>
        </div>

        <nav className="design-ref-jump-nav" aria-label="Page sections">
          {JUMP_LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              className="design-ref-jump-link"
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

      <main className="design-ref-main">
        <section id="themes" className="design-ref-section" aria-labelledby="themes-heading">
          <SectionHeading
            id="themes-heading"
            title="Themes"
            info="Preview Qrew workspace and library presets or switch color mode for this session."
          />

          <div className="design-preset-bar" aria-label="Theme preview controls">
            <div className="design-preset-strip" role="group" aria-label="Theme presets">
              <button
                type="button"
                aria-pressed={selectedPresetId === ""}
                className={`design-preset-pill ${selectedPresetId === "" ? "is-active" : ""}`}
                onClick={() => handlePresetChange("")}
              >
                {defaultBaselinePreset ? (
                  <span
                    className="design-preset-dot"
                    suppressHydrationWarning
                    style={{
                      backgroundColor:
                        selectedPresetId === ""
                          ? "var(--accent-default)"
                          : getPresetAccentDot(defaultBaselinePreset, resolvedMode),
                    }}
                    aria-hidden="true"
                  />
                ) : null}
                <span>Default</span>
              </button>

              {allPresets.map((preset) => {
                const isActive = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActive}
                    className={`design-preset-pill ${isActive ? "is-active" : ""}`}
                    onClick={() => handlePresetChange(preset.id)}
                    title={preset.description}
                  >
                    <span
                      className="design-preset-dot"
                      suppressHydrationWarning
                      style={{ backgroundColor: getPresetAccentDot(preset, resolvedMode) }}
                      aria-hidden="true"
                    />
                    <span>{getShortPresetLabel(preset.name)}</span>
                  </button>
                );
              })}
            </div>

            <div className="design-preset-right">
              <div className="design-ref-mode-group" role="group" aria-label="Color mode">
                {modeOptions.map((opt) => {
                  const isActive = mounted && modePreference === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={isActive}
                      className={`design-ref-mode-btn ${isActive ? "is-active" : ""}`}
                      onClick={() => setPersonalMode(opt.value)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <Button
                variant="ghost"
                size="sm"
                className={`design-reset-btn ${!hasActiveChanges ? "design-reset-btn--hidden" : ""}`.trim()}
                tabIndex={hasActiveChanges ? undefined : -1}
                aria-hidden={!hasActiveChanges || undefined}
                onClick={handleResetAll}
              >
                Reset{modifiedCount > 0 ? ` (${modifiedCount})` : ""}
              </Button>
            </div>
          </div>
        </section>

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
