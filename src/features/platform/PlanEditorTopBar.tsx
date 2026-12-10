"use client";

import React from "react";
import { Button, Input, QrewIcon, Switch } from "@/components/ui";
import { PLAN_COLOR_PRESETS } from "@/lib/plan-colors";
import styles from "./PlanModals.module.css";

interface PlanEditorTopBarProps {
  readonly name: string;
  readonly isPopular: boolean;
  readonly accentColor: string;
  readonly effectiveColor: string;
  readonly onToggleBestChoice: (checked: boolean) => void;
  readonly onSelectAccentColor: (color: string) => void;
}

export function PlanEditorTopBar({
  name,
  isPopular,
  accentColor,
  effectiveColor,
  onToggleBestChoice,
  onSelectAccentColor,
}: PlanEditorTopBarProps) {
  return (
    <div className={styles.topBar}>
      <div className={styles.topLeft}>
        <span className={styles.tierPill}>
          {isPopular ? `★ ${name.trim() || "Untitled Tier"}` : name.trim() || "Untitled Tier"}
        </span>
        <div className={styles.spotlight}>
          <Switch
            ariaLabel="Best Choice"
            checked={isPopular}
            onCheckedChange={onToggleBestChoice}
          />
          <span>Best Choice ★</span>
        </div>
      </div>

      <div className={styles.colors}>
        {PLAN_COLOR_PRESETS.map((preset) => {
          const isSelected = accentColor === preset.hex;
          return (
            <Button
              key={preset.hex}
              type="button"
              size="sm"
              variant="ghost"
              title={`${preset.label} (${preset.hex})`}
              aria-label={`${preset.label} (${preset.hex})`}
              aria-pressed={isSelected}
              className={`${styles.swatch}${isSelected ? ` ${styles.swatchSelected}` : ""}`}
              style={{ "--local-swatch-color": preset.hex }}
              onClick={() => onSelectAccentColor(preset.hex)}
            >
              {isSelected ? <QrewIcon name="check" /> : null}
            </Button>
          );
        })}

        <label className={styles.customColor} title="Pick any custom hex color">
          <Input
            type="color"
            size="sm"
            aria-label="Custom accent color"
            className={styles.colorInput}
            value={effectiveColor}
            onChange={(e) => onSelectAccentColor(e.target.value.toUpperCase())}
          />
          <span>Custom</span>
        </label>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={`${styles.defaultBtn}${accentColor ? "" : ` ${styles.defaultBtnMuted}`}`}
          onClick={() => onSelectAccentColor("")}
        >
          Default
        </Button>
      </div>
    </div>
  );
}
