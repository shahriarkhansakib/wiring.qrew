"use client";

import React, { useState } from "react";
import { Button, Input, Stack } from "@/components/ui";
import { cssColorToNormalizedOklch, cssColorToOklch } from "@/theme";
import styles from "./ThemeBuilder.module.css";
import studioStyles from "./ThemeCustomizer.module.css";

export function ColorPasteControl({
  inputId,
  ariaLabel,
  currentHex,
  placeholder,
  presets,
  onApplyColor,
}: {
  inputId: string;
  ariaLabel: string;
  currentHex: string;
  placeholder: string;
  presets: Array<{ label: string; hex: string }>;
  onApplyColor: (cssColor: string) => boolean;
}) {
  const [draftText, setDraftText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const displayedValue = draftText ?? currentHex.toUpperCase();

  const tryCommit = (raw: string, showInvalid: boolean) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setDraftText(null);
      setError(null);
      return;
    }
    const ok = onApplyColor(trimmed);
    if (ok) {
      setError(null);
      if (showInvalid) setDraftText(null);
    } else if (showInvalid) {
      setError("Use HEX, RGB, HSL, HWB, OKLAB, or OKLCH.");
    }
  };

  return (
    <Stack gap="2">
      <div className={styles.colorRow}>
        <Input
          type="color"
          size="sm"
          className={styles.colorInput}
          aria-label={ariaLabel}
          value={currentHex}
          onChange={(e) => {
            onApplyColor(e.target.value);
            setDraftText(null);
            setError(null);
          }}
        />
        <Input
          id={inputId}
          type="text"
          size="sm"
          placeholder={placeholder}
          value={displayedValue}
          onChange={(e) => {
            const val = e.target.value;
            setDraftText(val);
            if (onApplyColor(val)) {
              setError(null);
            }
          }}
          onBlur={(e) => tryCommit(e.target.value, true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              tryCommit(displayedValue, true);
            }
          }}
        />
      </div>

      {error ? <div className={studioStyles.inlineError}>{error}</div> : null}

      <div className={styles.swatchStrip}>
        {presets.map((sw) => (
          <Button
            key={sw.hex}
            variant="ghost"
            size="sm"
            className={styles.swatchDot}
            title={`${sw.label} (${sw.hex})`}
            aria-label={sw.label}
            style={{ "--local-swatch": sw.hex }}
            onClick={() => {
              onApplyColor(sw.hex);
              setDraftText(null);
              setError(null);
            }}
          />
        ))}
      </div>
    </Stack>
  );
}

export function TokenColorInput({
  tokenKey,
  value,
  hexPreview,
  onCommit,
}: {
  tokenKey: string;
  value: string;
  hexPreview: string;
  onCommit: (normalizedOklch: string) => void;
}) {
  const [draftText, setDraftText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tryCommit = (raw: string, showInvalid: boolean) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setDraftText(null);
      setError(null);
      return;
    }
    const normalized = cssColorToNormalizedOklch(trimmed);
    if (normalized) {
      onCommit(normalized);
      setError(null);
      if (showInvalid) setDraftText(null);
    } else if (showInvalid) {
      setError("Use HEX, RGB, HSL, HWB, OKLAB, or OKLCH.");
    }
  };

  return (
    <Stack gap="1">
      <div className={styles.colorRow}>
        <Input
          type="color"
          size="sm"
          className={styles.colorInput}
          aria-label={`Color picker for ${tokenKey}`}
          value={hexPreview}
          onChange={(e) => {
            const existingAlpha = cssColorToOklch(value)?.alpha;
            const normalized = cssColorToNormalizedOklch(
              e.target.value,
              existingAlpha !== undefined && existingAlpha < 1 ? existingAlpha : undefined
            );
            if (!normalized) return;
            onCommit(normalized);
            setDraftText(null);
            setError(null);
          }}
        />
        <Input
          type="text"
          size="sm"
          placeholder="oklch(...), #hex, hsl(...)"
          value={draftText ?? value}
          onChange={(e) => {
            const nextRaw = e.target.value;
            setDraftText(nextRaw);
            const normalized = cssColorToNormalizedOklch(nextRaw);
            if (normalized) {
              onCommit(normalized);
              setError(null);
            }
          }}
          onBlur={(e) => tryCommit(e.target.value, true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              tryCommit(draftText ?? value, true);
            }
          }}
        />
      </div>
      {error ? <div className={studioStyles.inlineError}>{error}</div> : null}
    </Stack>
  );
}
