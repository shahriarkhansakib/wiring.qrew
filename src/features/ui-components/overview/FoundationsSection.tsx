"use client";

import React from "react";
import { QrewIcon } from "@/components/ui";
import {
  MONO_FONT_OPTIONS,
  SANS_FONT_OPTIONS,
  TYPE_ROLE_SPECS,
} from "@/lib/design-tokens";
import type { SemanticTokens } from "@/theme";
import { SectionHeading } from "./SectionHeading";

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
      <section id="typography" className="design-ref-section" aria-labelledby="type-heading">
        <SectionHeading
          id="type-heading"
          title="Type"
          info="Switch Sans or Mono font families and edit any role's size, line-height, weight, or tracking token live."
        />

        <div className="design-font-bar">
          <div className="design-font-row">
            <span className="design-rail-label">Sans</span>
            <div className="design-font-pills" role="group" aria-label="Sans font family">
              {SANS_FONT_OPTIONS.map((font) => {
                const isSelected =
                  (font.id === "system" && !uiTokenOverrides["--font-sans"]) ||
                  activeSansStack === font.stack;
                return (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={`design-font-pill ${isSelected ? "is-active" : ""}`}
                    style={{ fontFamily: font.stack }}
                    onClick={() => {
                      if (font.id === "system") {
                        onResetUiTokens(["--font-sans"]);
                      } else {
                        onChangeUiToken("--font-sans", font.stack);
                      }
                    }}
                  >
                    {font.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="design-font-row">
            <span className="design-rail-label">Mono</span>
            <div className="design-font-pills" role="group" aria-label="Monospace font family">
              {MONO_FONT_OPTIONS.map((font) => {
                const isSelected =
                  (font.id === "system-mono" && !uiTokenOverrides["--font-mono"]) ||
                  activeMonoStack === font.stack;
                return (
                  <button
                    key={font.id}
                    type="button"
                    aria-pressed={isSelected}
                    className={`design-font-pill ${isSelected ? "is-active" : ""}`}
                    style={{ fontFamily: font.stack }}
                    onClick={() => {
                      if (font.id === "system-mono") {
                        onResetUiTokens(["--font-mono"]);
                      } else {
                        onChangeUiToken("--font-mono", font.stack);
                      }
                    }}
                  >
                    {font.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="design-type-scroll">
          <table className="design-type-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Specimen</th>
                <th className="is-spec">Size</th>
                <th className="is-spec">Line-height</th>
                <th className="is-spec">Weight</th>
                <th className="is-spec">Tracking</th>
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

                return (
                  <tr key={role.id}>
                    <td className="design-type-role">{role.label}</td>
                    <td
                      className="design-type-sample"
                      style={{
                        fontSize: `var(${role.sizeToken})`,
                        lineHeight: `var(${role.lhToken})`,
                        fontWeight: `var(${role.weightToken})`,
                        letterSpacing: `var(${role.trackingToken})`,
                        fontFamily: role.isMono ? "var(--font-mono)" : undefined,
                        color:
                          role.id === "label"
                            ? "var(--text-muted)"
                            : role.id === "sm" || role.id === "mono"
                              ? "var(--text-secondary)"
                              : undefined,
                      }}
                    >
                      {TYPE_DEMO_TEXT}
                    </td>
                    <td className="is-spec">
                      <input
                        type="text"
                        className="design-type-input"
                        aria-label={`${role.label} size (${role.sizeToken})`}
                        title={role.sizeToken}
                        value={sizeVal}
                        spellCheck={false}
                        onChange={(e) => onChangeUiToken(role.sizeToken, e.target.value)}
                      />
                    </td>
                    <td className="is-spec">
                      <input
                        type="text"
                        className="design-type-input design-type-input--narrow"
                        aria-label={`${role.label} line height (${role.lhToken})`}
                        title={role.lhToken}
                        value={lhVal}
                        spellCheck={false}
                        onChange={(e) => onChangeUiToken(role.lhToken, e.target.value)}
                      />
                    </td>
                    <td className="is-spec">
                      <input
                        type="text"
                        className="design-type-input design-type-input--narrow"
                        aria-label={`${role.label} weight (${role.weightToken})`}
                        title={role.weightToken}
                        value={weightVal}
                        spellCheck={false}
                        onChange={(e) => onChangeUiToken(role.weightToken, e.target.value)}
                      />
                    </td>
                    <td className="is-spec">
                      <input
                        type="text"
                        className="design-type-input"
                        aria-label={`${role.label} tracking (${role.trackingToken})`}
                        title={role.trackingToken}
                        value={trackingVal}
                        spellCheck={false}
                        onChange={(e) => onChangeUiToken(role.trackingToken, e.target.value)}
                      />
                    </td>
                    <td className="design-type-reset-cell">
                      <button
                        type="button"
                        className={`design-token-reset-btn ${!isModified ? "design-token-reset-btn--hidden" : ""}`.trim()}
                        tabIndex={isModified ? undefined : -1}
                        aria-hidden={!isModified || undefined}
                        onClick={() => onResetUiTokens(rowKeys)}
                        aria-label={`Reset ${role.label} tokens`}
                        title={`Reset ${role.label} tokens`}
                      >
                        <QrewIcon name="reset" size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              <tr>
                <td className="design-type-role">Tabular</td>
                <td
                  className="design-type-sample"
                  style={{
                    fontSize: "var(--type-h3-size)",
                    lineHeight: "var(--type-h3-lh)",
                    fontWeight: "var(--type-h3-weight)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  $148,920.50 · 99.98% · 00:42:18
                </td>
                <td className="is-spec">15px</td>
                <td className="is-spec">1.4</td>
                <td className="is-spec">600</td>
                <td className="is-spec">tabular</td>
                <td className="design-type-reset-cell" />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="radius" className="design-ref-section" aria-labelledby="radius-heading">
        <SectionHeading
          id="radius-heading"
          title="Radius, Shadows & Surfaces"
          info="Corner geometry, light-mode drop shadows, and stepped surface contrast across canvas, subtle, surface, and elevated layers."
        />

        <div className="design-tile-strip">
          {radiusItems.map((item) => (
            <div key={item.token} className="design-tile-item">
              <div
                className="design-tile-box"
                style={{ borderRadius: `var(${item.token})` }}
                aria-hidden="true"
              />
              <code className="design-mono-code">{item.token}</code>
              <span className="design-muted-meta">{item.value}</span>
            </div>
          ))}
          {shadowLevels.map((lvl) => (
            <div key={lvl.token} className="design-tile-item">
              <div
                className="design-tile-box"
                style={{ borderRadius: "var(--radius-md)", boxShadow: `var(${lvl.token})` }}
                aria-hidden="true"
              />
              <code className="design-mono-code">{lvl.token}</code>
            </div>
          ))}
        </div>

        <div className="design-surface-strip">
          {surfaceSteps.map((step) => (
            <div
              key={step.token}
              className="design-surface-tile"
              style={{ backgroundColor: `var(${step.token})` }}
            >
              <span className="design-surface-label">{step.label}</span>
              <code className="design-mono-code">{step.token}</code>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
