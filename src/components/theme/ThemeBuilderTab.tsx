"use client";

import React from "react";
import { Button, Input } from "@/components/ui";
import { BRAND_SWATCHES, NEUTRAL_SWATCHES } from "@/lib/theme-studio-swatches";
import {
  colorToAccentSeed,
  colorToNeutralSeed,
  formatSeedFormats,
  seedToHex,
  type ResolvedMode,
  type SemanticTokens,
  type ThemePreset,
} from "@/theme";
import { SeedLiveDemo } from "./SeedLiveDemo";
import { ColorPasteControl } from "./ThemeColorControls";
import { ThemeSurfaceGeometryCard } from "./ThemeSurfaceGeometryCard";
import builderStyles from "./ThemeBuilder.module.css";
import studioStyles from "./ThemeCustomizer.module.css";

export function ThemeBuilderTab({
  isSuperAdmin,
  draftPreset,
  workingPreset,
  seedDemoPreset,
  effectiveDemoMode,
  demoTokens,
  onDemoModeChange,
  onDuplicateCurrent,
  onUpdateDraft,
  onDiscardDraft,
  onSaveDraft,
}: {
  isSuperAdmin: boolean;
  draftPreset: ThemePreset | null;
  workingPreset: ThemePreset;
  seedDemoPreset: ThemePreset;
  effectiveDemoMode: ResolvedMode;
  demoTokens: SemanticTokens;
  onDemoModeChange: (mode: ResolvedMode) => void;
  onDuplicateCurrent: () => void;
  onUpdateDraft: (
    mutator: (draft: ThemePreset) => ThemePreset,
    options?: { clearOverrides?: boolean }
  ) => void;
  onDiscardDraft: () => void;
  onSaveDraft: (target: "update-or-create" | "as-copy") => void;
}) {
  const accentHex = seedToHex(workingPreset.seeds.accent.hue, workingPreset.seeds.accent.chroma);
  const accentFormats = formatSeedFormats(
    workingPreset.seeds.accent.hue,
    workingPreset.seeds.accent.chroma,
    0.55
  );
  const neutralHex = seedToHex(
    workingPreset.seeds.neutral.hue,
    workingPreset.seeds.neutral.chroma,
    0.48
  );
  const neutralFormats = formatSeedFormats(
    workingPreset.seeds.neutral.hue,
    workingPreset.seeds.neutral.chroma,
    0.48
  );

  return (
    <div className={studioStyles.section}>
      <div className={studioStyles.sectionHead}>
        <div>
          <h3 className={studioStyles.sectionTitle}>OKLCH Seed Studio</h3>
          <p className={studioStyles.sectionDesc}>
            Paste colors in HEX, RGB, HSL, HWB, OKLAB, or OKLCH, or fine-tune perceptual seeds.
            WCAG contrast is solved automatically for both Light and Dark modes.
          </p>
        </div>
        {!draftPreset ? (
          <Button size="sm" variant="secondary" onClick={onDuplicateCurrent}>
            Duplicate Current
          </Button>
        ) : null}
      </div>

      <div className={builderStyles.panelCard}>
        <div className={builderStyles.builderGrid}>
          <Input
            id="tc-seed-name"
            label="Preset Name"
            value={workingPreset.name}
            onChange={(e) => onUpdateDraft((d) => ({ ...d, name: e.target.value }))}
          />
          <Input
            id="tc-seed-desc"
            label="Description"
            value={workingPreset.description}
            onChange={(e) => onUpdateDraft((d) => ({ ...d, description: e.target.value }))}
          />
        </div>
      </div>

      <div className={builderStyles.studioSplit}>
        <div className={studioStyles.section}>
          <div className={builderStyles.panelCard}>
            <div className={builderStyles.fieldLabel}>
              <span>Brand Accent Color</span>
              <span className={studioStyles.tokenLabel}>Buttons, links, active states &amp; focus rings</span>
            </div>

            <div className={builderStyles.colorSummary}>
              <span
                className={builderStyles.colorChip}
                style={{ "--local-color": accentHex }}
                aria-hidden="true"
              />
              <div>
                <div className={builderStyles.fieldLabel}>Selected Accent</div>
                <div className={builderStyles.formatList}>
                  <span>{accentFormats.hex}</span>
                  <span>{accentFormats.hsl}</span>
                  <span>{accentFormats.oklch}</span>
                </div>
              </div>
            </div>

            <ColorPasteControl
              inputId="tc-accent-paste"
              ariaLabel="Pick brand accent color"
              currentHex={accentHex}
              placeholder="#2563EB, hsl(217, 83%, 53%), oklch(0.55 0.18 255)"
              presets={BRAND_SWATCHES}
              onApplyColor={(css) => {
                const seed = colorToAccentSeed(css);
                if (!seed) return false;
                onUpdateDraft(
                  (d) => ({ ...d, seeds: { ...d.seeds, accent: seed } }),
                  { clearOverrides: true }
                );
                return true;
              }}
            />

            <div className={builderStyles.builderGrid}>
              <div className={builderStyles.field}>
                <label className={builderStyles.fieldLabel} htmlFor="tc-accent-hue">
                  <span>Accent Hue</span>
                  <code>{Math.round(workingPreset.seeds.accent.hue)}°</code>
                </label>
                <Input
                  id="tc-accent-hue"
                  type="range"
                  className={builderStyles.range}
                  min={0}
                  max={360}
                  step={1}
                  value={workingPreset.seeds.accent.hue}
                  onChange={(e) =>
                    onUpdateDraft(
                      (d) => ({
                        ...d,
                        seeds: {
                          ...d.seeds,
                          accent: { ...d.seeds.accent, hue: Number(e.target.value) },
                        },
                      }),
                      { clearOverrides: true }
                    )
                  }
                />
              </div>

              <div className={builderStyles.field}>
                <label className={builderStyles.fieldLabel} htmlFor="tc-accent-chroma">
                  <span>Accent Chroma</span>
                  <code>{workingPreset.seeds.accent.chroma.toFixed(3)}</code>
                </label>
                <Input
                  id="tc-accent-chroma"
                  type="range"
                  className={builderStyles.range}
                  min={0.02}
                  max={0.28}
                  step={0.005}
                  value={workingPreset.seeds.accent.chroma}
                  onChange={(e) =>
                    onUpdateDraft(
                      (d) => ({
                        ...d,
                        seeds: {
                          ...d.seeds,
                          accent: { ...d.seeds.accent, chroma: Number(e.target.value) },
                        },
                      }),
                      { clearOverrides: true }
                    )
                  }
                />
              </div>
            </div>
          </div>

          <div className={builderStyles.panelCard}>
            <div className={builderStyles.fieldLabel}>
              <span>Neutral Base Color</span>
              <span className={studioStyles.tokenLabel}>Tints canvases, cards, borders &amp; typography</span>
            </div>

            <div className={builderStyles.colorSummary}>
              <span
                className={builderStyles.colorChip}
                style={{ "--local-color": neutralHex }}
                aria-hidden="true"
              />
              <div>
                <div className={builderStyles.fieldLabel}>Selected Neutral Tint</div>
                <div className={builderStyles.formatList}>
                  <span>{neutralFormats.hex}</span>
                  <span>{neutralFormats.hsl}</span>
                  <span>{neutralFormats.oklch}</span>
                </div>
              </div>
            </div>

            <div className={builderStyles.neutralRamp} aria-label="Derived neutral ramp">
              {[
                { label: "Canvas", token: demoTokens["--bg-canvas"] },
                { label: "Surface", token: demoTokens["--bg-surface"] },
                { label: "Subtle", token: demoTokens["--bg-subtle"] },
                { label: "Border", token: demoTokens["--border-default"] },
                { label: "Ink", token: demoTokens["--text-primary"] },
              ].map((step) => (
                <div key={step.label} className={builderStyles.neutralStep}>
                  <span
                    className={builderStyles.neutralStepSwatch}
                    style={{ "--local-color": step.token }}
                  />
                  <span>{step.label}</span>
                </div>
              ))}
            </div>

            <ColorPasteControl
              inputId="tc-neutral-paste"
              ariaLabel="Pick neutral tint color"
              currentHex={neutralHex}
              placeholder="#64748B, hsl(215, 25%, 27%), oklch(0.48 0.02 250)"
              presets={NEUTRAL_SWATCHES}
              onApplyColor={(css) => {
                const seed = colorToNeutralSeed(css);
                if (!seed) return false;
                onUpdateDraft(
                  (d) => ({ ...d, seeds: { ...d.seeds, neutral: { ...d.seeds.neutral, ...seed } } }),
                  { clearOverrides: true }
                );
                return true;
              }}
            />

            <div className={builderStyles.builderGrid}>
              <div className={builderStyles.field}>
                <label className={builderStyles.fieldLabel} htmlFor="tc-neutral-hue">
                  <span>Neutral Tint Hue</span>
                  <code>{Math.round(workingPreset.seeds.neutral.hue)}°</code>
                </label>
                <Input
                  id="tc-neutral-hue"
                  type="range"
                  className={builderStyles.range}
                  min={0}
                  max={360}
                  step={1}
                  value={workingPreset.seeds.neutral.hue}
                  onChange={(e) =>
                    onUpdateDraft(
                      (d) => ({
                        ...d,
                        seeds: {
                          ...d.seeds,
                          neutral: { ...d.seeds.neutral, hue: Number(e.target.value) },
                        },
                      }),
                      { clearOverrides: true }
                    )
                  }
                />
              </div>

              <div className={builderStyles.field}>
                <label className={builderStyles.fieldLabel} htmlFor="tc-neutral-chroma">
                  <span>Neutral Saturation</span>
                  <code>{workingPreset.seeds.neutral.chroma.toFixed(3)}</code>
                </label>
                <Input
                  id="tc-neutral-chroma"
                  type="range"
                  className={builderStyles.range}
                  min={0}
                  max={0.06}
                  step={0.002}
                  value={workingPreset.seeds.neutral.chroma}
                  onChange={(e) =>
                    onUpdateDraft(
                      (d) => ({
                        ...d,
                        seeds: {
                          ...d.seeds,
                          neutral: { ...d.seeds.neutral, chroma: Number(e.target.value) },
                        },
                      }),
                      { clearOverrides: true }
                    )
                  }
                />
              </div>
            </div>
          </div>

          <ThemeSurfaceGeometryCard preset={workingPreset} onUpdateDraft={onUpdateDraft} />
        </div>

        <SeedLiveDemo
          preset={seedDemoPreset}
          mode={effectiveDemoMode}
          onModeChange={onDemoModeChange}
          tokens={demoTokens}
        />
      </div>

      {draftPreset ? (
        <div className={studioStyles.rowActions}>
          <Button variant="secondary" onClick={onDiscardDraft}>
            Discard Draft
          </Button>
          <Button variant="secondary" onClick={() => onSaveDraft("as-copy")}>
            Save as New Preset
          </Button>
          <Button variant="primary" onClick={() => onSaveDraft("update-or-create")}>
            {isSuperAdmin ? "Save to Package" : "Save & Apply"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
