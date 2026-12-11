"use client";

import React from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, Input, QrewIcon } from "@/components/ui";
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
import overviewStyles from "./overview.module.css";
import tokenStyles from "./tokens.module.css";

const TOKEN_GROUPS: SemanticTokenMeta["group"][] = [
  "Surfaces",
  "Text",
  "Borders & Focus",
  "Accent",
  "Status",
  "Geometry & Elevation",
];

function toHex6(value: string): string {
  const hex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  const rgb = value ? parseCssColor(value) : null;
  if (!rgb) return `#${hex(0)}${hex(0)}${hex(0)}`;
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
    <section id="tokens" className={overviewStyles.section} aria-labelledby="tokens-heading">
      <SectionHeading
        id="tokens-heading"
        title="Tokens"
        info="Live Tier 2 CSS custom properties for the active mode. Click any swatch or edit any value inline to preview across the entire page."
      />

      <div className={tokenStyles.tokenGroups}>
        {TOKEN_GROUPS.map((groupName) => {
          const items = SEMANTIC_TOKEN_META.filter((item) => item.group === groupName);
          return (
            <div key={groupName} className={tokenStyles.tokenGroup}>
              <div className={tokenStyles.tokenGroupHead}>
                <h3 className={tokenStyles.tokenGroupTitle}>{groupName}</h3>
                <span className={tokenStyles.tokenGroupCount}>{items.length}</span>
              </div>

              <ul className={tokenStyles.tokenGrid}>
                {items.map((meta) => {
                  const rawOverride = modeOverrides[meta.key];
                  const cssPreviewValue = rawOverride ?? `var(${meta.key})`;
                  const displayValue = rawOverride ?? (mounted ? tokens[meta.key] ?? "" : "");
                  const isModified = rawOverride !== undefined;
                  const hexValue = meta.kind === "color" ? toHex6(displayValue) : toHex6("");

                  return (
                    <li
                      key={meta.key}
                      className={`${tokenStyles.tokenItem} ${isModified ? tokenStyles.tokenItemModified : ""}`.trim()}
                    >
                      <div className={tokenStyles.tokenPreview}>
                        {meta.kind === "color" ? (
                          <label
                            className={tokenStyles.tokenSwatch}
                            style={{ "--local-swatch-bg": cssPreviewValue }}
                            title={`Pick color for ${meta.key} (${meta.label})`}
                          >
                            <Input
                              type="color"
                              containerClassName={tokenStyles.tokenColorField}
                              className={tokenStyles.tokenColorInput}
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
                            className={tokenStyles.tokenRadiusChip}
                            style={{ "--local-chip-radius": cssPreviewValue }}
                            aria-hidden="true"
                          />
                        ) : (
                          <span
                            className={tokenStyles.tokenShadowChip}
                            style={{ "--local-chip-shadow": cssPreviewValue }}
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      <div className={tokenStyles.tokenInfo}>
                        <div className={tokenStyles.tokenTopRow}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={tokenStyles.tokenNameBtn}
                            onClick={() => void copyTokenName(meta.key)}
                            title={`${meta.label} — click to copy var(${meta.key})`}
                          >
                            {meta.key}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            iconOnly
                            className={`${tokenStyles.tokenResetBtn} ${!isModified ? tokenStyles.tokenResetBtnHidden : ""}`.trim()}
                            tabIndex={isModified ? undefined : -1}
                            aria-hidden={!isModified || undefined}
                            onClick={() => onResetToken(meta.key)}
                            aria-label={`Reset ${meta.key}`}
                            title={`Reset ${meta.key}`}
                          >
                            <QrewIcon name="reset" size={14} />
                          </Button>
                        </div>

                        <Input
                          type="text"
                          className={tokenStyles.tokenValueInput}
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
