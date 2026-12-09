"use client";

import React from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui";
import {
  SEMANTIC_TOKEN_META,
  cssColorToNormalizedOklch,
  cssColorToOklch,
  parseCssColor,
  type SemanticTokenKey,
  type SemanticTokenMeta,
  type SemanticTokens,
} from "@/theme";
import { SectionHeading } from "./SectionHeading";

const TOKEN_GROUPS: SemanticTokenMeta["group"][] = [
  "Surfaces",
  "Text",
  "Borders & Focus",
  "Accent",
  "Status",
  "Geometry & Elevation",
];

function toHex6(value: string): string {
  const rgb = parseCssColor(value);
  if (!rgb) return "#000000";
  const hex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${hex(rgb.r)}${hex(rgb.g)}${hex(rgb.b)}`;
}

interface TokenEditorSectionProps {
  tokens: SemanticTokens;
  mounted: boolean;
  modeOverrides: Partial<SemanticTokens>;
  onChangeToken: (key: SemanticTokenKey, value: string) => void;
  onResetToken: (key: SemanticTokenKey) => void;
}

export function TokenEditorSection({
  tokens,
  mounted,
  modeOverrides,
  onChangeToken,
  onResetToken,
}: TokenEditorSectionProps) {
  const { showToast } = useUiFeedback();

  const copyTokenName = async (key: SemanticTokenKey) => {
    try {
      await navigator.clipboard.writeText(`var(${key})`);
      showToast(`Copied var(${key})`, "info", 1800);
    } catch {
      showToast(`Token: ${key}`, "info", 1800);
    }
  };

  return (
    <section id="tokens" className="design-ref-section" aria-labelledby="tokens-heading">
      <SectionHeading
        id="tokens-heading"
        title="Tokens"
        info="Live Tier 2 CSS custom properties for the active mode. Click any swatch or edit any value inline to preview across the entire page."
      />

      <div className="design-token-groups">
        {TOKEN_GROUPS.map((groupName) => {
          const items = SEMANTIC_TOKEN_META.filter((item) => item.group === groupName);
          return (
            <div key={groupName} className="design-token-group">
              <div className="design-token-group-head">
                <h3 className="design-token-group-title">{groupName}</h3>
                <span className="design-token-group-count">{items.length}</span>
              </div>

              <ul className="design-token-grid">
                {items.map((meta) => {
                  const rawOverride = modeOverrides[meta.key];
                  const cssPreviewValue = rawOverride ?? `var(${meta.key})`;
                  const displayValue = rawOverride ?? (mounted ? tokens[meta.key] ?? "" : "");
                  const isModified = rawOverride !== undefined;
                  const hexValue =
                    meta.kind === "color" && displayValue ? toHex6(displayValue) : "#000000";

                  return (
                    <li
                      key={meta.key}
                      className={`design-token-item ${isModified ? "design-token-item--modified" : ""}`}
                    >
                      <div className="design-token-preview">
                        {meta.kind === "color" ? (
                          <label
                            className="design-token-swatch"
                            style={{ backgroundColor: cssPreviewValue }}
                            title={`Pick color for ${meta.key} (${meta.label})`}
                          >
                            <input
                              type="color"
                              className="design-token-color-input"
                              aria-label={`Pick color for ${meta.key}`}
                              value={hexValue}
                              onChange={(e) => {
                                const alpha = cssColorToOklch(displayValue)?.alpha;
                                if (alpha !== undefined && alpha < 1) {
                                  const next = cssColorToNormalizedOklch(e.target.value, alpha);
                                  onChangeToken(meta.key, next ?? e.target.value);
                                } else {
                                  onChangeToken(meta.key, e.target.value);
                                }
                              }}
                            />
                          </label>
                        ) : meta.kind === "length" ? (
                          <span
                            className="design-token-radius-chip"
                            style={{ borderRadius: cssPreviewValue }}
                            aria-hidden="true"
                          />
                        ) : (
                          <span
                            className="design-token-shadow-chip"
                            style={{ boxShadow: cssPreviewValue }}
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      <div className="design-token-info">
                        <div className="design-token-top-row">
                          <button
                            type="button"
                            className="design-token-name-btn"
                            onClick={() => void copyTokenName(meta.key)}
                            title={`${meta.label} — click to copy var(${meta.key})`}
                          >
                            {meta.key}
                          </button>
                          <button
                            type="button"
                            className={`design-token-reset-btn ${!isModified ? "design-token-reset-btn--hidden" : ""}`.trim()}
                            tabIndex={isModified ? undefined : -1}
                            aria-hidden={!isModified || undefined}
                            onClick={() => onResetToken(meta.key)}
                            aria-label={`Reset ${meta.key}`}
                            title={`Reset ${meta.key}`}
                          >
                            <QrewIcon name="reset" size={14} />
                          </button>
                        </div>

                        <input
                          type="text"
                          className="design-token-value-input"
                          aria-label={`Value for ${meta.key}`}
                          value={displayValue}
                          spellCheck={false}
                          onChange={(e) => onChangeToken(meta.key, e.target.value)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
