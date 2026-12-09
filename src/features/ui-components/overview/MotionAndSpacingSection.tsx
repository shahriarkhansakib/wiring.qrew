"use client";

import React, { useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, QrewIcon } from "@/components/ui";
import { BREAKPOINTS } from "@/lib/breakpoints";
import {
  CONTROL_SIZE_TOKENS,
  ICON_SIZE_TOKENS,
  LAYER_Z_TOKENS,
  MOTION_DURATION_TOKENS,
  MOTION_EASE_TOKENS,
  SPACING_TOKENS,
  type UiTokenMeta,
} from "@/lib/design-tokens";
import { SectionHeading } from "./SectionHeading";

interface MotionAndSpacingSectionProps {
  uiTokenOverrides: Record<string, string>;
  onChangeUiToken: (key: string, value: string) => void;
  onResetUiToken: (key: string) => void;
}

function TokenTileGrid({
  items,
  uiTokenOverrides,
  onChangeUiToken,
  onResetUiToken,
  onCopyToken,
  renderPreview,
}: {
  items: UiTokenMeta[];
  uiTokenOverrides: Record<string, string>;
  onChangeUiToken: (key: string, value: string) => void;
  onResetUiToken: (key: string) => void;
  onCopyToken: (key: string) => void;
  renderPreview?: (item: UiTokenMeta, value: string) => React.ReactNode;
}) {
  return (
    <ul className="design-token-grid">
      {items.map((item) => {
        const rawOverride = uiTokenOverrides[item.key];
        const value = rawOverride ?? item.defaultValue;
        const isModified = rawOverride !== undefined;

        return (
          <li
            key={item.key}
            className={`design-token-item ${isModified ? "design-token-item--modified" : ""}`}
          >
            {renderPreview ? (
              <div className="design-token-preview">{renderPreview(item, value)}</div>
            ) : null}

            <div className="design-token-info">
              <div className="design-token-top-row">
                <button
                  type="button"
                  className="design-token-name-btn"
                  onClick={() => onCopyToken(item.key)}
                  title={`${item.label} — click to copy var(${item.key})`}
                >
                  {item.key}
                </button>
                <button
                  type="button"
                  className={`design-token-reset-btn ${!isModified ? "design-token-reset-btn--hidden" : ""}`.trim()}
                  tabIndex={isModified ? undefined : -1}
                  aria-hidden={!isModified || undefined}
                  onClick={() => onResetUiToken(item.key)}
                  aria-label={`Reset ${item.key}`}
                  title={`Reset ${item.key}`}
                >
                  <QrewIcon name="reset" size={14} />
                </button>
              </div>

              <input
                type="text"
                className="design-token-value-input"
                aria-label={`Value for ${item.key}`}
                value={value}
                spellCheck={false}
                onChange={(e) => onChangeUiToken(item.key, e.target.value)}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function MotionAndSpacingSection({
  uiTokenOverrides,
  onChangeUiToken,
  onResetUiToken,
}: MotionAndSpacingSectionProps) {
  const { showToast } = useUiFeedback();
  const [selectedDurationKey, setSelectedDurationKey] = useState("--motion-duration-slow");
  const [selectedEaseKey, setSelectedEaseKey] = useState("--motion-ease-standard");
  const [motionAtEnd, setMotionAtEnd] = useState(false);

  const selectedDuration =
    MOTION_DURATION_TOKENS.find((t) => t.key === selectedDurationKey) ??
    MOTION_DURATION_TOKENS[MOTION_DURATION_TOKENS.length - 1];
  const selectedEase =
    MOTION_EASE_TOKENS.find((t) => t.key === selectedEaseKey) ?? MOTION_EASE_TOKENS[0];

  const activeDurationValue = uiTokenOverrides[selectedDuration.key] ?? selectedDuration.defaultValue;
  const activeEaseValue = uiTokenOverrides[selectedEase.key] ?? selectedEase.defaultValue;

  const copyToken = async (key: string) => {
    try {
      await navigator.clipboard.writeText(`var(${key})`);
      showToast(`Copied var(${key})`, "info", 1800);
    } catch {
      showToast(`Token: ${key}`, "info", 1800);
    }
  };

  return (
    <>
      {/* Motion & Easing */}
      <section id="motion" className="design-ref-section" aria-labelledby="motion-heading">
        <SectionHeading
          id="motion-heading"
          title="Motion & Easing"
          info="Standardized durations and cubic-bezier timing curves. Select a duration and curve, edit any token below, and press Play to preview."
          rightSlot={
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<QrewIcon name="play" size={13} />}
              onClick={() => setMotionAtEnd((prev) => !prev)}
            >
              {motionAtEnd ? "Reset" : "Play"}
            </Button>
          }
        />

        <div className="design-motion-stage">
          <div className="design-motion-controls">
            <div className="design-font-row">
              <span className="design-font-row-label">Duration</span>
              <div className="design-font-pills" role="group" aria-label="Preview duration">
                {MOTION_DURATION_TOKENS.map((dur) => (
                  <button
                    key={dur.key}
                    type="button"
                    aria-pressed={selectedDuration.key === dur.key}
                    className={`design-font-pill ${selectedDuration.key === dur.key ? "is-active" : ""}`}
                    onClick={() => setSelectedDurationKey(dur.key)}
                  >
                    {dur.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="design-font-row">
              <span className="design-font-row-label">Curve</span>
              <div className="design-font-pills" role="group" aria-label="Preview easing curve">
                {MOTION_EASE_TOKENS.map((ease) => (
                  <button
                    key={ease.key}
                    type="button"
                    aria-pressed={selectedEase.key === ease.key}
                    className={`design-font-pill ${selectedEase.key === ease.key ? "is-active" : ""}`}
                    onClick={() => setSelectedEaseKey(ease.key)}
                  >
                    {ease.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="design-motion-track-wrap">
            <div className="design-motion-meta">
              <span>
                {selectedDuration.key} ({activeDurationValue})
              </span>
              <span>
                {selectedEase.key} ({activeEaseValue})
              </span>
            </div>
            <div className="design-motion-track">
              <span
                className={`design-motion-dot ${motionAtEnd ? "is-end" : ""}`}
                style={{
                  transitionProperty: "transform",
                  transitionDuration: activeDurationValue,
                  transitionTimingFunction: activeEaseValue,
                }}
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div className="design-token-groups">
          <div className="design-token-group">
            <div className="design-token-group-head">
              <h3 className="design-token-group-title">Durations</h3>
              <span className="design-token-group-count">{MOTION_DURATION_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={MOTION_DURATION_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
            />
          </div>

          <div className="design-token-group">
            <div className="design-token-group-head">
              <h3 className="design-token-group-title">Easing Curves</h3>
              <span className="design-token-group-count">{MOTION_EASE_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={MOTION_EASE_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
            />
          </div>
        </div>
      </section>

      {/* Spacing, Sizing, Layers & Breakpoints */}
      <section id="spacing" className="design-ref-section" aria-labelledby="spacing-heading">
        <SectionHeading
          id="spacing-heading"
          title="Spacing, Sizing & Layers"
          info="4px rhythm spacing, interactive control heights (44px on coarse pointers), icon sizes, z-index layer stack, and responsive breakpoints."
        />

        <div className="design-token-groups">
          <div className="design-token-group">
            <div className="design-token-group-head">
              <h3 className="design-token-group-title">Control Heights</h3>
              <span className="design-token-group-count">{CONTROL_SIZE_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={CONTROL_SIZE_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
              renderPreview={(item) => (
                <span
                  className="design-control-height-chip"
                  style={{ height: `min(var(${item.key}), 36px)` }}
                  aria-hidden="true"
                />
              )}
            />
          </div>

          <div className="design-token-group">
            <div className="design-token-group-head">
              <h3 className="design-token-group-title">Icon Sizes</h3>
              <span className="design-token-group-count">{ICON_SIZE_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={ICON_SIZE_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
              renderPreview={(item) => {
                const px = parseInt(item.defaultValue, 10) || 16;
                return <QrewIcon name="settings" size={px} />;
              }}
            />
          </div>

          <div className="design-token-group">
            <div className="design-token-group-head">
              <h3 className="design-token-group-title">Spacing Scale</h3>
              <span className="design-token-group-count">{SPACING_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={SPACING_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
              renderPreview={(item) => (
                <span className="design-space-preview-track" aria-hidden="true">
                  <span
                    className="design-space-bar"
                    style={{ width: `min(var(${item.key}), 48px)` }}
                  />
                </span>
              )}
            />
          </div>

          <div className="design-token-group">
            <div className="design-token-group-head">
              <h3 className="design-token-group-title">Layers (Z-Index)</h3>
              <span className="design-token-group-count">{LAYER_Z_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={LAYER_Z_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
            />
          </div>

          <div className="design-token-group">
            <div className="design-token-group-head">
              <h3 className="design-token-group-title">Breakpoints</h3>
              <span className="design-token-group-count">{Object.keys(BREAKPOINTS).length}</span>
            </div>
            <ul className="design-token-grid">
              {Object.entries(BREAKPOINTS).map(([key, px]) => (
                <li key={key} className="design-token-item">
                  <div className="design-token-info">
                    <div className="design-token-top-row">
                      <code className="design-mono-code">BREAKPOINTS.{key}</code>
                    </div>
                    <span className="design-muted-meta">&gt;= {px}px</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
