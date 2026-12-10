"use client";

import React from "react";
import { Button } from "@/components/ui";
import type {
  BorderEmphasis,
  ContrastLevel,
  RadiusStyle,
  ShadowStyle,
  ThemePreset,
} from "@/theme";
import builderStyles from "./ThemeBuilder.module.css";

export function ThemeSurfaceGeometryCard({
  preset,
  onUpdateDraft,
}: {
  preset: ThemePreset;
  onUpdateDraft: (
    mutator: (draft: ThemePreset) => ThemePreset,
    options?: { clearOverrides?: boolean }
  ) => void;
}) {
  return (
    <div className={builderStyles.panelCard}>
      <div className={builderStyles.field}>
        <span className={builderStyles.fieldLabel}>Contrast Level</span>
        <div className={builderStyles.segGroup}>
          {(["soft", "balanced", "crisp"] as ContrastLevel[]).map((level) => (
            <Button
              key={level}
              size="sm"
              variant="ghost"
              className={`${builderStyles.segBtn}${
                preset.seeds.neutral.contrast === level ? ` ${builderStyles.segBtnActive}` : ""
              }`}
              onClick={() =>
                onUpdateDraft(
                  (d) => ({
                    ...d,
                    seeds: { ...d.seeds, neutral: { ...d.seeds.neutral, contrast: level } },
                  }),
                  { clearOverrides: true }
                )
              }
            >
              {level}
            </Button>
          ))}
        </div>
      </div>

      <div className={builderStyles.builderGrid}>
        <div className={builderStyles.field}>
          <span className={builderStyles.fieldLabel}>Corner Radius</span>
          <div className={builderStyles.segGroup}>
            {(["sharp", "rounded", "pill"] as RadiusStyle[]).map((rad) => (
              <Button
                key={rad}
                size="sm"
                variant="ghost"
                className={`${builderStyles.segBtn}${
                  preset.seeds.surfaceStyle.radius === rad ? ` ${builderStyles.segBtnActive}` : ""
                }`}
                onClick={() =>
                  onUpdateDraft(
                    (d) => ({
                      ...d,
                      seeds: {
                        ...d.seeds,
                        surfaceStyle: { ...d.seeds.surfaceStyle, radius: rad },
                      },
                    }),
                    { clearOverrides: true }
                  )
                }
              >
                {rad}
              </Button>
            ))}
          </div>
        </div>

        <div className={builderStyles.field}>
          <span className={builderStyles.fieldLabel}>Elevation Shadows</span>
          <div className={builderStyles.segGroup}>
            {(["flat", "subtle", "elevated"] as ShadowStyle[]).map((sh) => (
              <Button
                key={sh}
                size="sm"
                variant="ghost"
                className={`${builderStyles.segBtn}${
                  preset.seeds.surfaceStyle.shadow === sh ? ` ${builderStyles.segBtnActive}` : ""
                }`}
                onClick={() =>
                  onUpdateDraft(
                    (d) => ({
                      ...d,
                      seeds: {
                        ...d.seeds,
                        surfaceStyle: { ...d.seeds.surfaceStyle, shadow: sh },
                      },
                    }),
                    { clearOverrides: true }
                  )
                }
              >
                {sh}
              </Button>
            ))}
          </div>
        </div>

        <div className={builderStyles.field}>
          <span className={builderStyles.fieldLabel}>Border Emphasis</span>
          <div className={builderStyles.segGroup}>
            {(["subtle", "normal", "strong"] as BorderEmphasis[]).map((be) => (
              <Button
                key={be}
                size="sm"
                variant="ghost"
                className={`${builderStyles.segBtn}${
                  preset.seeds.surfaceStyle.borderEmphasis === be
                    ? ` ${builderStyles.segBtnActive}`
                    : ""
                }`}
                onClick={() =>
                  onUpdateDraft(
                    (d) => ({
                      ...d,
                      seeds: {
                        ...d.seeds,
                        surfaceStyle: { ...d.seeds.surfaceStyle, borderEmphasis: be },
                      },
                    }),
                    { clearOverrides: true }
                  )
                }
              >
                {be}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
