"use client";

import React, { useMemo, useState } from "react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { DEFAULT_COLOR_INPUT_HEX } from "@/lib/theme-studio-swatches";
import {
  SEMANTIC_TOKEN_META,
  auditPresetContrast,
  oklchToHex,
  type ResolvedMode,
  type SemanticTokenKey,
  type SemanticTokenMeta,
  type SemanticTokens,
  type ThemePreset,
} from "@/theme";
import { SeedLiveDemo } from "./SeedLiveDemo";
import { TokenColorInput } from "./ThemeColorControls";
import { TOKEN_GROUPS, toHexForColorInput } from "./theme-customizer-helpers";
import builderStyles from "./ThemeBuilder.module.css";
import studioStyles from "./ThemeCustomizer.module.css";

export function ThemeTokensTab({
  workingPreset,
  workingTokens,
  effectiveInspectMode,
  importText,
  importError,
  onInspectModeChange,
  onUpdateDraft,
  onImportTextChange,
  onCopyExportJson,
  onImportJson,
  onResetAll,
}: {
  workingPreset: ThemePreset;
  workingTokens: SemanticTokens;
  effectiveInspectMode: ResolvedMode;
  importText: string;
  importError: string | null;
  onInspectModeChange: (mode: ResolvedMode) => void;
  onUpdateDraft: (mutator: (draft: ThemePreset) => ThemePreset) => void;
  onImportTextChange: (value: string) => void;
  onCopyExportJson: () => void;
  onImportJson: () => void;
  onResetAll: () => void;
}) {
  const [tokenGroup, setTokenGroup] = useState<"All" | SemanticTokenMeta["group"]>("All");
  const [tokenSearch, setTokenSearch] = useState("");

  const contrastAudit = useMemo(() => auditPresetContrast(workingTokens), [workingTokens]);
  const currentOverrides = workingPreset.overrides?.[effectiveInspectMode] ?? {};

  const filteredTokenMeta = useMemo(() => {
    const q = tokenSearch.trim().toLowerCase();
    return SEMANTIC_TOKEN_META.filter((m) => {
      if (tokenGroup !== "All" && m.group !== tokenGroup) return false;
      if (!q) return true;
      return m.key.toLowerCase().includes(q) || m.label.toLowerCase().includes(q);
    });
  }, [tokenGroup, tokenSearch]);

  return (
    <div className={studioStyles.section}>
      <div className={studioStyles.sectionHead}>
        <div>
          <h3 className={studioStyles.sectionTitle}>
            Semantic Tokens &amp; WCAG Audit ({workingPreset.name})
          </h3>
          <p className={studioStyles.sectionDesc}>
            Inspect or override individual Tier 2 tokens per mode and verify WCAG contrast.
          </p>
        </div>
      </div>

      <div className={builderStyles.studioSplit}>
        <div className={studioStyles.section}>
          <div className={builderStyles.auditGrid}>
            {contrastAudit.map((item) => (
              <div key={item.id} className={builderStyles.auditCard}>
                <div>
                  <div className={studioStyles.tokenKey}>{item.label}</div>
                  <div className={studioStyles.tokenLabel}>
                    {item.ratio}:1 (target ≥ {item.target}:1)
                  </div>
                </div>
                <span
                  className={`${builderStyles.auditGrade} ${
                    item.pass ? builderStyles.auditGradePass : builderStyles.auditGradeFail
                  }`}
                >
                  {item.grade}
                </span>
              </div>
            ))}
          </div>

          <div className={studioStyles.rowActions}>
            <Input
              type="search"
              size="sm"
              placeholder="Search token (e.g. --bg-surface, --accent)"
              value={tokenSearch}
              onChange={(e) => setTokenSearch(e.target.value)}
            />
            <Select
              size="sm"
              aria-label="Filter token group"
              value={tokenGroup}
              options={TOKEN_GROUPS.map((g) => ({ value: g, label: g }))}
              onChange={(e) => setTokenGroup(e.target.value as "All" | SemanticTokenMeta["group"])}
            />
          </div>

          <div className={studioStyles.tokenList}>
            {filteredTokenMeta.map((meta) => {
              const val = workingTokens[meta.key];
              const isOverridden = Boolean(currentOverrides[meta.key]);
              const hexPreview =
                meta.kind === "color"
                  ? toHexForColorInput(val, oklchToHex(0.55, 0.15, 255))
                  : DEFAULT_COLOR_INPUT_HEX;

              return (
                <div key={meta.key} className={studioStyles.tokenRow}>
                  <div>
                    <div className={studioStyles.tokenKey}>{meta.key}</div>
                    <div className={studioStyles.tokenLabel}>
                      {meta.label} · {meta.group}
                    </div>
                  </div>

                  {meta.kind === "color" ? (
                    <TokenColorInput
                      key={`${effectiveInspectMode}-${meta.key}`}
                      tokenKey={meta.key}
                      value={val}
                      hexPreview={hexPreview}
                      onCommit={(normalizedOklch) =>
                        onUpdateDraft((d) => ({
                          ...d,
                          overrides: {
                            ...d.overrides,
                            [effectiveInspectMode]: {
                              ...(d.overrides?.[effectiveInspectMode] ?? {}),
                              [meta.key]: normalizedOklch,
                            },
                          },
                        }))
                      }
                    />
                  ) : (
                    <Input
                      type="text"
                      size="sm"
                      value={val}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        onUpdateDraft((d) => ({
                          ...d,
                          overrides: {
                            ...d.overrides,
                            [effectiveInspectMode]: {
                              ...(d.overrides?.[effectiveInspectMode] ?? {}),
                              [meta.key]: nextVal,
                            },
                          },
                        }));
                      }}
                    />
                  )}

                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!isOverridden}
                    onClick={() =>
                      onUpdateDraft((d) => {
                        const modeMap = { ...(d.overrides?.[effectiveInspectMode] ?? {}) };
                        delete modeMap[meta.key as SemanticTokenKey];
                        return {
                          ...d,
                          overrides: {
                            ...d.overrides,
                            [effectiveInspectMode]:
                              Object.keys(modeMap).length > 0 ? modeMap : undefined,
                          },
                        };
                      })
                    }
                  >
                    Reset
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        <SeedLiveDemo
          preset={workingPreset}
          mode={effectiveInspectMode}
          onModeChange={onInspectModeChange}
          tokens={workingTokens}
        />
      </div>

      <div className={builderStyles.panelCard}>
        <div className={studioStyles.sectionHead}>
          <div className={studioStyles.sectionTitle}>JSON Preset Portability &amp; Reset</div>
          <div className={studioStyles.rowActions}>
            <Button size="sm" variant="secondary" onClick={onCopyExportJson}>
              Export Current JSON
            </Button>
            <Button size="sm" variant="danger" onClick={onResetAll}>
              Reset All Theme Data
            </Button>
          </div>
        </div>

        <Textarea
          className={studioStyles.jsonBox}
          placeholder='Paste exported preset JSON ("thememachine.preset.v1") here to import...'
          value={importText}
          onChange={(e) => onImportTextChange(e.target.value)}
        />

        {importError ? <div className={studioStyles.inlineError}>{importError}</div> : null}

        <div className={studioStyles.rowActions}>
          <Button size="sm" variant="primary" disabled={!importText.trim()} onClick={onImportJson}>
            Import Preset JSON
          </Button>
        </div>
      </div>
    </div>
  );
}
