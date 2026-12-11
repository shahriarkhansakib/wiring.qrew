"use client";

import React from "react";
import { Button, Input, QrewIcon } from "@/components/ui";
import {
  MONO_FONT_OPTIONS,
  SANS_FONT_OPTIONS,
  TYPE_ROLE_SPECS,
} from "@/lib/design-tokens";
import type { SemanticTokens } from "@/theme";
import { SectionHeading } from "./SectionHeading";
import overviewStyles from "./overview.module.css";
import tokenStyles from "./tokens.module.css";

interface FoundationsSectionProps {
  tokens: SemanticTokens;
  uiTokenOverrides: Record<string, string>;
  onChangeUiToken: (key: string, value: string) => void;
  onResetUiTokens: (keys: string[]) => void;
}

const TYPE_DEMO_TEXT = "Approve the office budget";

export function FoundationsSection({
  tokens,
  uiTokenOverrides,
  onChangeUiToken,
  onResetUiTokens,
}: FoundationsSectionProps) {
  const activeSansStack = uiTokenOverrides["--font-sans"] ?? SANS_FONT_OPTIONS[0].stack;
  const activeMonoStack = uiTokenOverrides["--font-mono"] ?? MONO_FONT_OPTIONS[0].stack;

  const radiusItems = [
    { token: "--radius-xs", value: "4px" },
    { token: "--radius-sm", value: tokens["--radius-sm"] },
    { token: "--radius-md", value: tokens["--radius-md"] },
    { token: "--radius-lg", value: tokens["--radius-lg"] },
    { token: "--radius-full", value: "9999px" },
  ];

  const shadowLevels = [
    { token: "--shadow-xs" },
    { token: "--shadow-sm" },
    { token: "--shadow-md" },
    { token: "--shadow-lg" },
  ];

  const surfaceSteps = [
    { token: "--bg-canvas", label: "Canvas" },
    { token: "--bg-subtle", label: "Subtle" },
    { token: "--bg-surface", label: "Surface" },
    { token: "--bg-elevated", label: "Elevated" },
  ];

  return (
    <>
      <section id="typography" className={overviewStyles.section} aria-labelledby="type-heading">
        <SectionHeading
          id="type-heading"
          title="Type"
          info="Switch Sans or Mono font families and edit any role's size, line-height, weight, or tracking token live."
        />

        <div className={tokenStyles.fontBar}>
          <div className={tokenStyles.fontRow}>
            <span className={overviewStyles.railLabel}>Sans</span>
            <div className={tokenStyles.fontPills} role="group" aria-label="Sans font family">
              {SANS_FONT_OPTIONS.map((font) => {
                const isSelected =
                  (font.id === "system" && !uiTokenOverrides["--font-sans"]) ||
                  activeSansStack === font.stack;
                return (
                  <Button
                    key={font.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-pressed={isSelected}
                    className={`${tokenStyles.fontPill} ${isSelected ? tokenStyles.fontPillActive : ""}`.trim()}
                    style={{ "--local-font-stack": font.stack }}
                    onClick={() => {
                      if (font.id === "system") {
                        onResetUiTokens(["--font-sans"]);
                      } else {
                        onChangeUiToken("--font-sans", font.stack);
                      }
                    }}
                  >
                    {font.label}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className={tokenStyles.fontRow}>
            <span className={overviewStyles.railLabel}>Mono</span>
            <div className={tokenStyles.fontPills} role="group" aria-label="Monospace font family">
              {MONO_FONT_OPTIONS.map((font) => {
                const isSelected =
                  (font.id === "system-mono" && !uiTokenOverrides["--font-mono"]) ||
                  activeMonoStack === font.stack;
                return (
                  <Button
                    key={font.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-pressed={isSelected}
                    className={`${tokenStyles.fontPill} ${isSelected ? tokenStyles.fontPillActive : ""}`.trim()}
                    style={{ "--local-font-stack": font.stack }}
                    onClick={() => {
                      if (font.id === "system-mono") {
                        onResetUiTokens(["--font-mono"]);
                      } else {
                        onChangeUiToken("--font-mono", font.stack);
                      }
                    }}
                  >
                    {font.label}
                  </Button>
                );
              })}
            </div>
          </div>
        </div>

        <div className={tokenStyles.typeScroll}>
          <table className={tokenStyles.typeTable}>
            <thead>
              <tr>
                <th>Role</th>
                <th>Specimen</th>
                <th className={tokenStyles.typeSpecCell}>Size</th>
                <th className={tokenStyles.typeSpecCell}>Line-height</th>
                <th className={tokenStyles.typeSpecCell}>Weight</th>
                <th className={tokenStyles.typeSpecCell}>Tracking</th>
                <th aria-label="Reset row" />
              </tr>
            </thead>
            <tbody>
              {TYPE_ROLE_SPECS.map((role) => {
                const sizeVal = uiTokenOverrides[role.sizeToken] ?? role.defaultSize;
                const lhVal = uiTokenOverrides[role.lhToken] ?? role.defaultLh;
                const weightVal = uiTokenOverrides[role.weightToken] ?? role.defaultWeight;
                const trackingVal = uiTokenOverrides[role.trackingToken] ?? role.defaultTracking;
                const rowKeys = [role.sizeToken, role.lhToken, role.weightToken, role.trackingToken];
                const isModified = rowKeys.some((k) => uiTokenOverrides[k] !== undefined);
                const sampleColor =
                  role.id === "label"
                    ? "var(--text-muted)"
                    : role.id === "sm" || role.id === "mono"
                      ? "var(--text-secondary)"
                      : "var(--text-primary)";

                return (
                  <tr key={role.id}>
                    <td className={tokenStyles.typeRole}>{role.label}</td>
                    <td
                      className={tokenStyles.typeSample}
                      style={{
                        "--local-sample-size": `var(${role.sizeToken})`,
                        "--local-sample-lh": `var(${role.lhToken})`,
                        "--local-sample-weight": `var(${role.weightToken})`,
                        "--local-sample-tracking": `var(${role.trackingToken})`,
                        "--local-sample-font": role.isMono ? "var(--font-mono)" : "var(--font-sans)",
                        "--local-sample-color": sampleColor,
                      }}
                    >
                      {TYPE_DEMO_TEXT}
                    </td>
                    <td className={tokenStyles.typeSpecCell}>
                      <Input
                        type="text"
                        containerClassName={tokenStyles.typeInputField}
                        className={tokenStyles.typeInput}
                        aria-label={`${role.label} size (${role.sizeToken})`}
                        title={role.sizeToken}
                        value={sizeVal}
                        spellCheck={false}
                        onChange={(e) => onChangeUiToken(role.sizeToken, e.target.value)}
                      />
                    </td>
                    <td className={tokenStyles.typeSpecCell}>
                      <Input
                        type="text"
                        containerClassName={tokenStyles.typeInputField}
                        className={`${tokenStyles.typeInput} ${tokenStyles.typeInputNarrow}`}
                        aria-label={`${role.label} line height (${role.lhToken})`}
                        title={role.lhToken}
                        value={lhVal}
                        spellCheck={false}
                        onChange={(e) => onChangeUiToken(role.lhToken, e.target.value)}
                      />
                    </td>
                    <td className={tokenStyles.typeSpecCell}>
                      <Input
                        type="text"
                        containerClassName={tokenStyles.typeInputField}
                        className={`${tokenStyles.typeInput} ${tokenStyles.typeInputNarrow}`}
                        aria-label={`${role.label} weight (${role.weightToken})`}
                        title={role.weightToken}
                        value={weightVal}
                        spellCheck={false}
                        onChange={(e) => onChangeUiToken(role.weightToken, e.target.value)}
                      />
                    </td>
                    <td className={tokenStyles.typeSpecCell}>
                      <Input
                        type="text"
                        containerClassName={tokenStyles.typeInputField}
                        className={tokenStyles.typeInput}
                        aria-label={`${role.label} tracking (${role.trackingToken})`}
                        title={role.trackingToken}
                        value={trackingVal}
                        spellCheck={false}
                        onChange={(e) => onChangeUiToken(role.trackingToken, e.target.value)}
                      />
                    </td>
                    <td className={tokenStyles.typeResetCell}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        className={`${tokenStyles.tokenResetBtn} ${!isModified ? tokenStyles.tokenResetBtnHidden : ""}`.trim()}
                        tabIndex={isModified ? undefined : -1}
                        aria-hidden={!isModified || undefined}
                        onClick={() => onResetUiTokens(rowKeys)}
                        aria-label={`Reset ${role.label} tokens`}
                        title={`Reset ${role.label} tokens`}
                      >
                        <QrewIcon name="reset" size={14} />
                      </Button>
                    </td>
                  </tr>
                );
              })}

              <tr>
                <td className={tokenStyles.typeRole}>Tabular</td>
                <td className={tokenStyles.typeSampleTabular}>
                  $148,920.50 · 99.98% · 00:42:18
                </td>
                <td className={tokenStyles.typeSpecCell}>15px</td>
                <td className={tokenStyles.typeSpecCell}>1.4</td>
                <td className={tokenStyles.typeSpecCell}>600</td>
                <td className={tokenStyles.typeSpecCell}>tabular</td>
                <td className={tokenStyles.typeResetCell} />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="radius" className={overviewStyles.section} aria-labelledby="radius-heading">
        <SectionHeading
          id="radius-heading"
          title="Radius, Shadows & Surfaces"
          info="Corner geometry, light-mode drop shadows, and stepped surface contrast across canvas, subtle, surface, and elevated layers."
        />

        <div className={tokenStyles.tileStrip}>
          {radiusItems.map((item) => (
            <div key={item.token} className={tokenStyles.tileItem}>
              <div
                className={tokenStyles.tileBox}
                style={{ "--local-tile-radius": `var(${item.token})` }}
                aria-hidden="true"
              />
              <code className={overviewStyles.monoCode}>{item.token}</code>
              <span className={overviewStyles.mutedMeta}>{item.value}</span>
            </div>
          ))}
          {shadowLevels.map((lvl) => (
            <div key={lvl.token} className={tokenStyles.tileItem}>
              <div
                className={tokenStyles.tileBox}
                style={{
                  "--local-tile-radius": "var(--radius-md)",
                  "--local-tile-shadow": `var(${lvl.token})`,
                }}
                aria-hidden="true"
              />
              <code className={overviewStyles.monoCode}>{lvl.token}</code>
            </div>
          ))}
        </div>

        <div className={tokenStyles.surfaceStrip}>
          {surfaceSteps.map((step) => (
            <div
              key={step.token}
              className={tokenStyles.surfaceTile}
              style={{ "--local-surface-bg": `var(${step.token})` }}
            >
              <span className={tokenStyles.surfaceLabel}>{step.label}</span>
              <code className={overviewStyles.monoCode}>{step.token}</code>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
