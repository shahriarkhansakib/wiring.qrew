"use client";

import React, { useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, Input, QrewIcon } from "@/components/ui";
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
import overviewStyles from "./overview.module.css";
import tokenStyles from "./tokens.module.css";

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
    <ul className={tokenStyles.tokenGrid}>
      {items.map((item) => {
        const rawOverride = uiTokenOverrides[item.key];
        const value = rawOverride ?? item.defaultValue;
        const isModified = rawOverride !== undefined;

        return (
          <li
            key={item.key}
            className={`${tokenStyles.tokenItem} ${isModified ? tokenStyles.tokenItemModified : ""}`.trim()}
          >
            {renderPreview ? (
              <div className={tokenStyles.tokenPreview}>{renderPreview(item, value)}</div>
            ) : null}

            <div className={tokenStyles.tokenInfo}>
              <div className={tokenStyles.tokenTopRow}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={tokenStyles.tokenNameBtn}
                  onClick={() => onCopyToken(item.key)}
                  title={`${item.label} — click to copy var(${item.key})`}
                >
                  {item.key}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  iconOnly
                  className={`${tokenStyles.tokenResetBtn} ${!isModified ? tokenStyles.tokenResetBtnHidden : ""}`.trim()}
                  tabIndex={isModified ? undefined : -1}
                  aria-hidden={!isModified || undefined}
                  onClick={() => onResetUiToken(item.key)}
                  aria-label={`Reset ${item.key}`}
                  title={`Reset ${item.key}`}
                >
                  <QrewIcon name="reset" size={14} />
                </Button>
              </div>

              <Input
                type="text"
                className={tokenStyles.tokenValueInput}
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
      <section id="motion" className={overviewStyles.section} aria-labelledby="motion-heading">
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

        <div className={tokenStyles.motionStage}>
          <div className={tokenStyles.motionControls}>
            <div className={tokenStyles.fontRow}>
              <span className={tokenStyles.fontRowLabel}>Duration</span>
              <div className={tokenStyles.fontPills} role="group" aria-label="Preview duration">
                {MOTION_DURATION_TOKENS.map((dur) => (
                  <Button
                    key={dur.key}
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-pressed={selectedDuration.key === dur.key}
                    className={`${tokenStyles.fontPill} ${selectedDuration.key === dur.key ? tokenStyles.fontPillActive : ""}`.trim()}
                    onClick={() => setSelectedDurationKey(dur.key)}
                  >
                    {dur.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className={tokenStyles.fontRow}>
              <span className={tokenStyles.fontRowLabel}>Curve</span>
              <div className={tokenStyles.fontPills} role="group" aria-label="Preview easing curve">
                {MOTION_EASE_TOKENS.map((ease) => (
                  <Button
                    key={ease.key}
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-pressed={selectedEase.key === ease.key}
                    className={`${tokenStyles.fontPill} ${selectedEase.key === ease.key ? tokenStyles.fontPillActive : ""}`.trim()}
                    onClick={() => setSelectedEaseKey(ease.key)}
                  >
                    {ease.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className={tokenStyles.motionTrackWrap}>
            <div className={tokenStyles.motionMeta}>
              <span>
                {selectedDuration.key} ({activeDurationValue})
              </span>
              <span>
                {selectedEase.key} ({activeEaseValue})
              </span>
            </div>
            <div className={tokenStyles.motionTrack}>
              <span
                className={`${tokenStyles.motionDot} ${motionAtEnd ? tokenStyles.motionDotEnd : ""}`.trim()}
                style={{
                  "--local-motion-duration": activeDurationValue,
                  "--local-motion-ease": activeEaseValue,
                }}
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <div className={tokenStyles.tokenGroups}>
          <div className={tokenStyles.tokenGroup}>
            <div className={tokenStyles.tokenGroupHead}>
              <h3 className={tokenStyles.tokenGroupTitle}>Durations</h3>
              <span className={tokenStyles.tokenGroupCount}>{MOTION_DURATION_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={MOTION_DURATION_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
            />
          </div>

          <div className={tokenStyles.tokenGroup}>
            <div className={tokenStyles.tokenGroupHead}>
              <h3 className={tokenStyles.tokenGroupTitle}>Easing Curves</h3>
              <span className={tokenStyles.tokenGroupCount}>{MOTION_EASE_TOKENS.length}</span>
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
      <section id="spacing" className={overviewStyles.section} aria-labelledby="spacing-heading">
        <SectionHeading
          id="spacing-heading"
          title="Spacing, Sizing & Layers"
          info="4px rhythm spacing, interactive control heights (44px on coarse pointers), icon sizes, z-index layer stack, and responsive breakpoints."
        />

        <div className={tokenStyles.tokenGroups}>
          <div className={tokenStyles.tokenGroup}>
            <div className={tokenStyles.tokenGroupHead}>
              <h3 className={tokenStyles.tokenGroupTitle}>Control Heights</h3>
              <span className={tokenStyles.tokenGroupCount}>{CONTROL_SIZE_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={CONTROL_SIZE_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
              renderPreview={(item) => (
                <span
                  className={tokenStyles.controlHeightChip}
                  style={{ "--local-control-h": `min(var(${item.key}), calc(var(--space-8) + var(--space-1)))` }}
                  aria-hidden="true"
                />
              )}
            />
          </div>

          <div className={tokenStyles.tokenGroup}>
            <div className={tokenStyles.tokenGroupHead}>
              <h3 className={tokenStyles.tokenGroupTitle}>Icon Sizes</h3>
              <span className={tokenStyles.tokenGroupCount}>{ICON_SIZE_TOKENS.length}</span>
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

          <div className={tokenStyles.tokenGroup}>
            <div className={tokenStyles.tokenGroupHead}>
              <h3 className={tokenStyles.tokenGroupTitle}>Spacing Scale</h3>
              <span className={tokenStyles.tokenGroupCount}>{SPACING_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={SPACING_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
              renderPreview={(item) => (
                <span className={tokenStyles.spacePreviewTrack} aria-hidden="true">
                  <span
                    className={tokenStyles.spaceBar}
                    style={{ "--local-space-w": `min(var(${item.key}), var(--space-12))` }}
                  />
                </span>
              )}
            />
          </div>

          <div className={tokenStyles.tokenGroup}>
            <div className={tokenStyles.tokenGroupHead}>
              <h3 className={tokenStyles.tokenGroupTitle}>Layers (Z-Index)</h3>
              <span className={tokenStyles.tokenGroupCount}>{LAYER_Z_TOKENS.length}</span>
            </div>
            <TokenTileGrid
              items={LAYER_Z_TOKENS}
              uiTokenOverrides={uiTokenOverrides}
              onChangeUiToken={onChangeUiToken}
              onResetUiToken={onResetUiToken}
              onCopyToken={(k) => void copyToken(k)}
            />
          </div>

          <div className={tokenStyles.tokenGroup}>
            <div className={tokenStyles.tokenGroupHead}>
              <h3 className={tokenStyles.tokenGroupTitle}>Breakpoints</h3>
              <span className={tokenStyles.tokenGroupCount}>{Object.keys(BREAKPOINTS).length}</span>
            </div>
            <ul className={tokenStyles.tokenGrid}>
              {Object.entries(BREAKPOINTS).map(([key, px]) => (
                <li key={key} className={tokenStyles.tokenItem}>
                  <div className={tokenStyles.tokenInfo}>
                    <div className={tokenStyles.tokenTopRow}>
                      <code className={overviewStyles.monoCode}>BREAKPOINTS.{key}</code>
                    </div>
                    <span className={overviewStyles.mutedMeta}>&gt;= {px}px</span>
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
