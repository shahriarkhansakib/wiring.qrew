"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  PLATFORM_SCOPE_ID,
  getBundledPresetsForPackage,
} from "@/lib/theme-governance";
import {
  SEMANTIC_TOKEN_META,
  auditPresetContrast,
  colorToAccentSeed,
  colorToNeutralSeed,
  cssColorToNormalizedOklch,
  cssColorToOklch,
  exportThemePresetJson,
  formatSeedFormats,
  generateModeTokens,
  oklchToHex,
  parseCssColor,
  parseImportedPresetJson,
  seedToHex,
  type BorderEmphasis,
  type ContrastLevel,
  type RadiusStyle,
  type ResolvedMode,
  type RuleMatchType,
  type SemanticTokenKey,
  type SemanticTokenMeta,
  type SemanticTokens,
  type ShadowStyle,
  type ThemePreset,
  type ThemeRule,
} from "@/theme";

type StudioTab = "presets" | "builder" | "rules" | "tokens";

const BRAND_SWATCHES = [
  { label: "Platform Blue", hex: "#2563EB" },
  { label: "Tenant Violet", hex: "#7C3AED" },
  { label: "Office Teal", hex: "#0F766E" },
  { label: "Config Amber", hex: "#EA580C" },
  { label: "Emerald", hex: "#059669" },
  { label: "Crimson", hex: "#DC2626" },
  { label: "Indigo", hex: "#4F46E5" },
  { label: "Cyan", hex: "#0891B2" },
];

const NEUTRAL_SWATCHES = [
  { label: "Pure Gray", hex: "#737373" },
  { label: "Cool Slate", hex: "#64748B" },
  { label: "Deep Navy", hex: "#334155" },
  { label: "Warm Stone", hex: "#78716C" },
  { label: "Graphite", hex: "#6B7280" },
  { label: "Maritime Ink", hex: "#475569" },
  { label: "Sandstone", hex: "#857A6E" },
];

function ColorPasteControl({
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
      setError("Use HEX (#2563EB), RGB, HSL, HWB, OKLAB, or OKLCH.");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div className="tc-color-row">
        <input
          type="color"
          className="tc-color-input"
          aria-label={ariaLabel}
          value={currentHex}
          onChange={(e) => {
            onApplyColor(e.target.value);
            setDraftText(null);
            setError(null);
          }}
        />
        <input
          id={inputId}
          type="text"
          className="form-input"
          style={{ fontFamily: "var(--font-mono)", fontSize: "12px", flex: 1 }}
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

      {error ? (
        <div style={{ fontSize: "11px", color: "var(--status-danger-text)" }}>{error}</div>
      ) : null}

      <div className="tc-swatch-strip">
        {presets.map((sw) => (
          <button
            key={sw.hex}
            type="button"
            className="tc-swatch-dot"
            title={`${sw.label} (${sw.hex})`}
            aria-label={sw.label}
            style={{ backgroundColor: sw.hex }}
            onClick={() => {
              onApplyColor(sw.hex);
              setDraftText(null);
              setError(null);
            }}
          />
        ))}
      </div>
    </div>
  );
}

function TokenColorInput({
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
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", width: "100%" }}>
      <div className="tc-color-row">
        <input
          type="color"
          className="tc-color-input"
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
        <input
          type="text"
          className="form-input"
          style={{ fontFamily: "var(--font-mono)", fontSize: "12px", flex: 1 }}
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
      {error ? (
        <div style={{ fontSize: "11px", color: "var(--status-danger-text)" }}>{error}</div>
      ) : null}
    </div>
  );
}

function SeedLiveDemo({
  preset,
  mode,
  onModeChange,
  tokens,
}: {
  preset: ThemePreset;
  mode: ResolvedMode;
  onModeChange: (next: ResolvedMode) => void;
  tokens: SemanticTokens;
}) {
  const demoRows = [
    {
      title: "Port Logistics API",
      meta: "View logs",
      isLink: true,
      status: "Active",
      bg: "--status-success-bg",
      border: "--status-success-border",
      text: "--status-success-text",
    },
    {
      title: "Quarterly Billing Sync",
      meta: "2 pending approvals",
      isLink: false,
      status: "Pending",
      bg: "--status-warning-bg",
      border: "--status-warning-border",
      text: "--status-warning-text",
    },
    {
      title: "Webhook Retry Queue",
      meta: "1 failed delivery",
      isLink: false,
      status: "Error",
      bg: "--status-danger-bg",
      border: "--status-danger-border",
      text: "--status-danger-text",
    },
    {
      title: "Audit Export",
      meta: "Scheduled · 02:00 UTC",
      isLink: false,
      status: "Info",
      bg: "--status-info-bg",
      border: "--status-info-border",
      text: "--status-info-text",
    },
  ] as const;

  return (
    <div className="tc-demo-sticky">
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <span className="tc-section-title" style={{ fontSize: "13px" }}>
          Live Preview
        </span>
        <div
          className="tc-seg-group"
          role="group"
          aria-label="Demo preview mode"
          style={{ width: "120px", marginLeft: "auto" }}
        >
          {(["light", "dark"] as ResolvedMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`tc-seg-btn${mode === m ? " active" : ""}`}
              onClick={() => onModeChange(m)}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div
        className="tc-demo-canvas"
        style={{
          ...(tokens as unknown as React.CSSProperties),
          backgroundColor: tokens["--bg-canvas"],
          color: tokens["--text-primary"],
          borderColor: tokens["--border-default"],
          borderRadius: tokens["--radius-md"],
        }}
        data-demo-mode={mode}
      >
        {/* Slim App Bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
            backgroundColor: tokens["--bg-surface"],
            borderBottom: `1px solid ${tokens["--border-subtle"]}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
            <span
              style={{
                width: "22px",
                height: "22px",
                borderRadius: tokens["--radius-sm"],
                backgroundColor: tokens["--accent-default"],
                color: tokens["--text-on-accent"],
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "11px",
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {(preset.name || "Q").charAt(0).toUpperCase()}
            </span>
            <span
              style={{
                fontSize: "12.5px",
                fontWeight: 700,
                color: tokens["--text-primary"],
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {preset.name || "Custom Theme"}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", fontSize: "11.5px" }}>
            <span
              style={{
                fontWeight: 600,
                color: tokens["--text-link"],
                borderBottom: `2px solid ${tokens["--focus-ring"]}`,
                paddingBottom: "2px",
              }}
            >
              Overview
            </span>
            <span style={{ color: tokens["--text-secondary"] }}>Tasks</span>
            <span style={{ color: tokens["--text-secondary"] }}>Members</span>
          </div>
        </div>

        {/* Workspace Canvas */}
        <div style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "12px" }}>
          {/* Page Header directly on Canvas */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <div>
              <div style={{ fontSize: "14px", fontWeight: 700, color: tokens["--text-primary"] }}>
                Q3 Operations
              </div>
              <div style={{ fontSize: "11.5px", color: tokens["--text-muted"] }}>
                Updated 4m ago
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <button
                type="button"
                tabIndex={-1}
                style={{
                  padding: "5px 10px",
                  borderRadius: tokens["--radius-sm"],
                  border: `1px solid ${tokens["--border-default"]}`,
                  backgroundColor: tokens["--bg-surface"],
                  color: tokens["--text-primary"],
                  fontSize: "11.5px",
                  fontWeight: 600,
                }}
              >
                Export
              </button>
              <button
                type="button"
                tabIndex={-1}
                style={{
                  padding: "5px 11px",
                  borderRadius: tokens["--radius-sm"],
                  border: "none",
                  backgroundColor: tokens["--accent-default"],
                  color: tokens["--text-on-accent"],
                  fontSize: "11.5px",
                  fontWeight: 600,
                  boxShadow: tokens["--shadow-sm"],
                }}
              >
                New Entry
              </button>
            </div>
          </div>

          {/* Single Surface Card */}
          <div
            style={{
              backgroundColor: tokens["--bg-surface"],
              border: `1px solid ${tokens["--border-default"]}`,
              borderRadius: tokens["--radius-md"],
              boxShadow: tokens["--shadow-md"],
              overflow: "hidden",
            }}
          >
            {/* Interactive Form Field */}
            <div
              style={{
                padding: "12px 14px",
                borderBottom: `1px solid ${tokens["--border-subtle"]}`,
                display: "flex",
                flexDirection: "column",
                gap: "5px",
              }}
            >
              <label
                htmlFor="tc-demo-workspace-input"
                style={{ fontSize: "11.5px", fontWeight: 600, color: tokens["--text-secondary"] }}
              >
                Workspace Name
              </label>
              <input
                id="tc-demo-workspace-input"
                type="text"
                className="tc-demo-input"
                defaultValue="Chittagong Port Ops"
                placeholder="Click to test focus ring..."
              />
            </div>

            {/* Hairline Rows */}
            <div>
              {demoRows.map((row, idx) => (
                <div
                  key={row.title}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "9px 14px",
                    borderBottom:
                      idx < demoRows.length - 1
                        ? `1px solid ${tokens["--border-subtle"]}`
                        : undefined,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: "12px",
                        fontWeight: 600,
                        color: tokens["--text-primary"],
                      }}
                    >
                      {row.title}
                    </div>
                    <div
                      style={{
                        fontSize: "11px",
                        color: row.isLink ? tokens["--text-link"] : tokens["--text-muted"],
                        fontWeight: row.isLink ? 600 : 400,
                      }}
                    >
                      {row.meta}
                    </div>
                  </div>
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: tokens["--radius-sm"],
                      fontSize: "10.5px",
                      fontWeight: 600,
                      backgroundColor: tokens[row.bg],
                      border: `1px solid ${tokens[row.border]}`,
                      color: tokens[row.text],
                      flexShrink: 0,
                    }}
                  >
                    {row.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const TOKEN_GROUPS: Array<"All" | SemanticTokenMeta["group"]> = [
  "All",
  "Surfaces",
  "Text",
  "Borders & Focus",
  "Accent",
  "Status",
  "Geometry & Elevation",
];

function makeEditableClone(preset: ThemePreset): ThemePreset {
  const cloned = structuredClone(preset);
  if (!cloned.isBuiltIn) {
    return cloned;
  }
  const now = new Date().toISOString();
  return {
    ...cloned,
    id: `custom-${preset.id.replace(/^custom-/, "")}-${Date.now().toString(36)}`,
    name: `${preset.name} Custom`,
    description: `Customized from ${preset.name}`,
    isBuiltIn: false,
    basedOnId: preset.id,
    overrides: undefined,
    createdAt: now,
    updatedAt: now,
  };
}

function toHexForColorInput(cssValue: string, fallback = "#2563eb"): string {
  const rgb = parseCssColor(cssValue);
  if (!rgb) return fallback;
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function ThemeCustomizer({
  variant = "page",
  scope = "personal",
  targetScopeId,
}: {
  variant?: "page" | "drawer";
  scope?: "super-admin" | "personal";
  targetScopeId?: string;
}) {
  const isSuperAdmin = scope === "super-admin";
  const effectiveTargetScopeId = targetScopeId || PLATFORM_SCOPE_ID;

  const {
    theme,
    governance,
    personalGlobalMode,
    personalOverride,
    getPackage,
    updatePackage,
    resetPackage,
    savePackagePreset,
    deletePackagePreset,
    duplicatePackagePreset,
    upsertPackageRule,
    deletePackageRule,
    togglePackageRule,
    resetPackageRules,
    setPersonalPreset,
    setPersonalMode,
    savePersonalPreset,
    deletePersonalPreset,
    upsertPersonalRule,
    deletePersonalRule,
    togglePersonalRule,
    setUsePersonalRules,
    resetPersonalOverrides,
  } = useQrewTheme();

  const { showToast, confirmDialog } = useUiFeedback();

  const {
    mounted,
    pathname,
    allPresets,
    activePreset,
    resolvedMode,
    matchedRule,
    clearStudioPreview,
  } = theme;

  const targetPackage = useMemo(
    () => (isSuperAdmin ? getPackage(effectiveTargetScopeId) : null),
    [isSuperAdmin, getPackage, effectiveTargetScopeId]
  );

  const features = governance.effectiveFeatures;
  const canSwitchMode = isSuperAdmin ? true : features.allowModeSwitch;
  const canSwitchPreset = isSuperAdmin ? true : features.allowPresetSwitch || features.allowSeedBuilder;
  const canUseSeedBuilder = isSuperAdmin ? true : features.allowSeedBuilder;
  const canEditRawTokens = isSuperAdmin ? true : features.allowSeedBuilder && features.allowTokenOverrides;
  const canManageRules = isSuperAdmin ? true : features.allowWorkspaceRules;

  const displayedPresets = useMemo(() => {
    if (isSuperAdmin && targetPackage) {
      return getBundledPresetsForPackage(targetPackage);
    }
    const personalCustom = features.allowSeedBuilder ? personalOverride.customPresets : [];
    return [...governance.bundledPresets, ...personalCustom];
  }, [
    isSuperAdmin,
    targetPackage,
    governance.bundledPresets,
    features.allowSeedBuilder,
    personalOverride.customPresets,
  ]);

  const packagePresetIds = useMemo(
    () => new Set(targetPackage?.packagePresets.map((p) => p.id) ?? []),
    [targetPackage]
  );
  const personalPresetIds = useMemo(
    () => new Set(personalOverride.customPresets.map((p) => p.id)),
    [personalOverride.customPresets]
  );

  const displayedRules = useMemo(() => {
    if (isSuperAdmin && targetPackage) return targetPackage.workspaceRules;
    return personalOverride.customRules.length > 0
      ? personalOverride.customRules
      : governance.activePackage.workspaceRules;
  }, [isSuperAdmin, targetPackage, personalOverride.customRules, governance.activePackage.workspaceRules]);

  const [activeTab, setActiveTab] = useState<StudioTab>("presets");
  const [inspectMode, setInspectMode] = useState<ResolvedMode | null>(null);
  const [demoMode, setDemoMode] = useState<ResolvedMode | null>(null);
  const [draftPreset, setDraftPreset] = useState<ThemePreset | null>(null);
  const [tokenGroup, setTokenGroup] = useState<"All" | SemanticTokenMeta["group"]>("All");
  const [tokenSearch, setTokenSearch] = useState("");
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

  // Add-rule form state
  const [newRuleLabel, setNewRuleLabel] = useState("");
  const [newRuleType, setNewRuleType] = useState<RuleMatchType>("workspace");
  const [newRulePattern, setNewRulePattern] = useState("");
  const [newRulePresetId, setNewRulePresetId] = useState("");

  const effectiveInspectMode: ResolvedMode = inspectMode ?? resolvedMode;
  const defaultDemoMode: ResolvedMode =
    isSuperAdmin && targetPackage && targetPackage.defaultMode !== "auto"
      ? targetPackage.defaultMode
      : resolvedMode;
  const effectiveDemoMode: ResolvedMode = demoMode ?? defaultDemoMode;

  const currentScopeSelectedPreset = useMemo(() => {
    if (isSuperAdmin && targetPackage) {
      const defId = targetPackage.defaultPresetId;
      return (
        (defId && displayedPresets.find((p) => p.id === defId)) ||
        displayedPresets.find((p) => p.id === "qrew-tenant-purple") ||
        displayedPresets[0] ||
        activePreset
      );
    }
    const nonPreviewId = personalOverride.presetId ?? governance.inheritedPresetId;
    return allPresets.find((p) => p.id === nonPreviewId) ?? activePreset;
  }, [
    isSuperAdmin,
    targetPackage,
    displayedPresets,
    allPresets,
    personalOverride.presetId,
    governance.inheritedPresetId,
    activePreset,
  ]);

  const workingPreset: ThemePreset = draftPreset ?? currentScopeSelectedPreset;

  const seedDemoPreset: ThemePreset = useMemo(() => {
    if ((!draftPreset || workingPreset.isBuiltIn) && workingPreset.overrides) {
      return { ...workingPreset, overrides: undefined };
    }
    return workingPreset;
  }, [draftPreset, workingPreset]);

  useEffect(() => {
    clearStudioPreview();
    return () => {
      clearStudioPreview();
    };
  }, [clearStudioPreview]);

  const workingTokens = useMemo(
    () => generateModeTokens(workingPreset, effectiveInspectMode),
    [workingPreset, effectiveInspectMode]
  );

  const demoTokens = useMemo(
    () => generateModeTokens(seedDemoPreset, effectiveDemoMode),
    [seedDemoPreset, effectiveDemoMode]
  );

  const contrastAudit = useMemo(() => auditPresetContrast(workingTokens), [workingTokens]);

  const anyRuleEnabled = useMemo(
    () =>
      isSuperAdmin && targetPackage
        ? targetPackage.useWorkspaceRules && displayedRules.some((r) => r.enabled)
        : displayedRules.some((r) => r.enabled),
    [isSuperAdmin, targetPackage, displayedRules]
  );

  const startOrUpdateDraft = (
    mutator: (draft: ThemePreset) => ThemePreset,
    options?: { clearOverrides?: boolean }
  ) => {
    if (!canUseSeedBuilder) return;
    const base = draftPreset ? structuredClone(draftPreset) : makeEditableClone(workingPreset);
    const updated = mutator(base);
    if (options?.clearOverrides) {
      updated.overrides = undefined;
    }
    setDraftPreset(updated);
  };

  const applyPresetSelection = (presetId: string, target: "auto" | "rule" | "global") => {
    if (!canSwitchPreset) return;
    if (draftPreset) {
      setDraftPreset(null);
    }
    clearStudioPreview();
    if (isSuperAdmin) {
      updatePackage(effectiveTargetScopeId, (prev) => ({
        ...prev,
        defaultPresetId: presetId,
      }));
      showToast("Package default preset updated.", "success");
      return;
    }

    if (target === "rule" && matchedRule && canManageRules && personalOverride.useCustomRules) {
      upsertPersonalRule({ ...matchedRule, presetId });
      showToast(`Updated your personal rule "${matchedRule.label}".`, "success");
      return;
    }
    setPersonalPreset(presetId);
    showToast("Personal theme preset updated (only for you).", "success");
  };

  const handleSaveDraft = (saveTarget: "update-or-create" | "as-copy") => {
    if (!canUseSeedBuilder || !draftPreset) return;
    const now = new Date().toISOString();
    const baseDraft = draftPreset;
    const slugName =
      baseDraft.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 24) || "theme";

    const idPrefix = isSuperAdmin ? "pkg" : "custom";
    const targetPreset: ThemePreset =
      saveTarget === "as-copy"
        ? {
            ...structuredClone(baseDraft),
            id: `${idPrefix}-${slugName}-${Date.now().toString(36)}`,
            name: `${baseDraft.name.trim() || "Custom"} Copy`,
            isBuiltIn: false,
            createdAt: now,
            updatedAt: now,
          }
        : {
            ...baseDraft,
            id:
              isSuperAdmin && !packagePresetIds.has(baseDraft.id)
                ? `pkg-${slugName}-${Date.now().toString(36)}`
                : !isSuperAdmin && !personalPresetIds.has(baseDraft.id)
                ? `custom-${slugName}-${Date.now().toString(36)}`
                : baseDraft.id,
            name: baseDraft.name.trim() || "Custom Theme",
            isBuiltIn: false,
            updatedAt: now,
          };

    setDraftPreset(null);
    clearStudioPreview();

    if (isSuperAdmin) {
      savePackagePreset(effectiveTargetScopeId, targetPreset);
      showToast(`Saved "${targetPreset.name}" into this Theme Package.`, "success");
      return;
    }

    savePersonalPreset(targetPreset);
    setPersonalPreset(targetPreset.id);
    showToast(`Saved personal preset "${targetPreset.name}" for your account.`, "success");
  };

  const handleToggleAllWorkspaceRules = (enable: boolean) => {
    if (!canManageRules) return;
    if (isSuperAdmin) {
      updatePackage(effectiveTargetScopeId, (prev) => ({
        ...prev,
        useWorkspaceRules: enable,
        workspaceRules: prev.workspaceRules.map((r) => ({ ...r, enabled: enable })),
      }));
      showToast(
        enable ? "Package workspace rules enabled." : "Workspace rules disabled; using package default preset.",
        "info"
      );
      return;
    }
    setUsePersonalRules(enable);
    showToast(
      enable ? "Personal workspace rules enabled." : "Personal rules disabled; inheriting package default.",
      "info"
    );
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRules) return;
    const pattern = newRulePattern.trim();
    if (!pattern) {
      showToast("Enter a workspace slug or route pattern.", "danger");
      return;
    }
    const presetId = newRulePresetId || workingPreset.id;
    const rule: ThemeRule = {
      id: `rule-${Date.now().toString(36)}`,
      label: newRuleLabel.trim() || pattern,
      matchType: newRuleType,
      pattern,
      presetId,
      mode: "inherit",
      enabled: true,
    };
    if (isSuperAdmin) {
      upsertPackageRule(effectiveTargetScopeId, rule);
    } else {
      upsertPersonalRule(rule);
    }
    setNewRuleLabel("");
    setNewRulePattern("");
    showToast(`Added rule "${rule.label}".`, "success");
  };

  const handleImportJson = () => {
    setImportError(null);
    const parsed = parseImportedPresetJson(importText);
    if (!parsed.ok) {
      setImportError(parsed.error);
      return;
    }
    if (isSuperAdmin) {
      const pkgPreset: ThemePreset = {
        ...parsed.preset,
        id: parsed.preset.id.startsWith("pkg-")
          ? parsed.preset.id
          : `pkg-${parsed.preset.id.replace(/^custom-/, "")}`,
      };
      savePackagePreset(effectiveTargetScopeId, pkgPreset);
      setImportText("");
      showToast(`Imported "${pkgPreset.name}" into this Theme Package.`, "success");
      return;
    }
    savePersonalPreset(parsed.preset);
    setPersonalPreset(parsed.preset.id);
    setImportText("");
    showToast(`Imported personal preset "${parsed.preset.name}".`, "success");
  };

  const handleCopyExportJson = async () => {
    const json = exportThemePresetJson(workingPreset);
    try {
      await navigator.clipboard.writeText(json);
      showToast(`Copied "${workingPreset.name}" preset JSON to clipboard.`, "success");
    } catch {
      setImportText(json);
      showToast("Clipboard unavailable — JSON placed in the editor box below.", "info");
    }
  };

  const handleResetAll = () => {
    confirmDialog({
      title: isSuperAdmin ? "Reset Theme Package" : "Reset Personal Theme Overrides",
      message: isSuperAdmin
        ? "Restore this package's built-in presets, default theme, and permissions back to standard defaults?"
        : "Clear your personal preset, mode, and rule overrides and inherit the tenant's delivered Theme Package?",
      confirmText: isSuperAdmin ? "Reset Package" : "Reset to Package Default",
      confirmClass: "btn-danger",
      onConfirm: () => {
        if (isSuperAdmin) {
          resetPackage(effectiveTargetScopeId);
          showToast("Theme Package restored to defaults.", "info");
        } else {
          resetPersonalOverrides();
          showToast("Personal theme overrides cleared.", "info");
        }
      },
    });
  };

  const filteredTokenMeta = useMemo(() => {
    const q = tokenSearch.trim().toLowerCase();
    return SEMANTIC_TOKEN_META.filter((m) => {
      if (tokenGroup !== "All" && m.group !== tokenGroup) return false;
      if (!q) return true;
      return m.key.toLowerCase().includes(q) || m.label.toLowerCase().includes(q);
    });
  }, [tokenGroup, tokenSearch]);

  const accentHex = seedToHex(workingPreset.seeds.accent.hue, workingPreset.seeds.accent.chroma);
  const accentFormats = formatSeedFormats(
    workingPreset.seeds.accent.hue,
    workingPreset.seeds.accent.chroma,
    0.55
  );
  const neutralHex = seedToHex(
    workingPreset.seeds.neutral.hue,
    workingPreset.seeds.neutral.chroma,
    0.48
  );
  const neutralFormats = formatSeedFormats(
    workingPreset.seeds.neutral.hue,
    workingPreset.seeds.neutral.chroma,
    0.48
  );
  const currentOverrides = workingPreset.overrides?.[effectiveInspectMode] ?? {};

  return (
    <div className={`theme-customizer tc-variant-${variant}`}>
      {/* Draft Action Sticky Bar */}
      {draftPreset ? (
        <div className="tc-preview-bar" role="status">
          <div>
            <div className="tc-preview-bar-title">
              Unsaved Draft: {draftPreset.name}
            </div>
            <div className="tc-preview-bar-sub">
              {isSuperAdmin
                ? "Previewed live inside the studio card without changing Qrew or any tenant workspace until saved."
                : "Previewed live inside the studio card without changing the surrounding UI until saved."}
            </div>
          </div>
          <div className="tc-preview-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setDraftPreset(null);
              }}
            >
              Discard
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleSaveDraft("as-copy")}
            >
              Save Copy
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleSaveDraft("update-or-create")}
            >
              {isSuperAdmin ? "Save to Package" : "Save & Apply"}
            </button>
          </div>
        </div>
      ) : null}

      {/* Studio Navigation Tabs */}
      <div className="tc-tabs" role="tablist" aria-label="Theme Studio Sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "presets"}
          className={`tc-tab-btn${activeTab === "presets" ? " active" : ""}`}
          onClick={() => setActiveTab("presets")}
        >
          {isSuperAdmin ? "Presets" : "Presets & Mode"}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "builder"}
          className={`tc-tab-btn${activeTab === "builder" ? " active" : ""}`}
          disabled={!canUseSeedBuilder}
          title={
            canUseSeedBuilder
              ? "Customize OKLCH color seeds and surface geometry"
              : "Disabled by tenant customization permissions"
          }
          onClick={() => setActiveTab("builder")}
        >
          Seed Builder
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "rules"}
          className={`tc-tab-btn${activeTab === "rules" ? " active" : ""}`}
          disabled={!canManageRules}
          title={
            canManageRules
              ? "Configure per-workspace and route theme rules"
              : "Disabled by tenant customization permissions"
          }
          onClick={() => setActiveTab("rules")}
        >
          Workspace Rules ({displayedRules.filter((r) => r.enabled).length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tokens"}
          className={`tc-tab-btn${activeTab === "tokens" ? " active" : ""}`}
          disabled={!canEditRawTokens}
          title={
            canEditRawTokens
              ? "Inspect & override all 46 semantic tokens, contrast audit, and JSON"
              : "Disabled by tenant customization permissions"
          }
          onClick={() => setActiveTab("tokens")}
        >
          Tokens &amp; Audit
        </button>
      </div>

      {/* TAB 1: PRESETS & MODE */}
      {activeTab === "presets" ? (
        <div className="tc-section">
          {!isSuperAdmin ? (
            <>
              <div className="tc-section-head">
                <div>
                  <h3 className="tc-section-title">Color Mode</h3>
                  <p className="tc-section-desc">
                    Choose System, Light, or Dark appearance for your own view.
                  </p>
                </div>
              </div>

              <div className="tc-mode-row">
                {(
                  [
                    { value: "auto", label: "System", sub: "Follows OS light/dark" },
                    { value: "light", label: "Light", sub: "Crisp daylight surfaces" },
                    { value: "dark", label: "Dark", sub: "Low-glare dark surfaces" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`tc-choice-card${
                      (personalGlobalMode ?? governance.inheritedMode) === opt.value ? " active" : ""
                    }`}
                    disabled={!canSwitchMode}
                    onClick={() => {
                      setPersonalMode(opt.value);
                      showToast(`Color mode set to ${opt.label}.`, "info");
                    }}
                  >
                    <span className="tc-choice-title">{opt.label}</span>
                    <span className="tc-choice-sub">{opt.sub}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}

          <div className="tc-section-head" style={{ marginTop: isSuperAdmin ? 0 : "6px" }}>
            <div>
              <h3 className="tc-section-title">
                {isSuperAdmin
                  ? `Package Presets (${displayedPresets.length})`
                  : `Available Presets (${displayedPresets.length})`}
              </h3>
              <p className="tc-section-desc">
                {isSuperAdmin
                  ? "Craft custom presets for this package or select which bundled preset is the default."
                  : canSwitchPreset
                  ? "Select a preset from your tenant's Theme Package to apply only for your own view."
                  : "Preset switching is currently locked by tenant customization permissions."}
              </p>
            </div>
            {canUseSeedBuilder ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setDraftPreset(makeEditableClone(workingPreset));
                  setActiveTab("builder");
                }}
              >
                + {isSuperAdmin ? "Craft Custom Preset" : "Customize Personal Preset"}
              </button>
            ) : null}
          </div>

          {!isSuperAdmin && matchedRule && canManageRules ? (
            <div className="tc-rule-notice">
              <span>
                Active route <code>{pathname}</code> matches rule{" "}
                <strong>{matchedRule.label}</strong>.
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleToggleAllWorkspaceRules(false)}
              >
                Disable Personal Rules
              </button>
            </div>
          ) : null}

          <div className="tc-preset-grid">
            {displayedPresets.map((preset) => {
              const previewTokens = generateModeTokens(preset, resolvedMode);
              const isCurrent = isSuperAdmin
                ? targetPackage?.defaultPresetId === preset.id
                : activePreset.id === preset.id;
              const isPackageCustom = packagePresetIds.has(preset.id);
              const isPersonal = personalPresetIds.has(preset.id);
              const canDeleteThis =
                canUseSeedBuilder &&
                ((isSuperAdmin && isPackageCustom) || (!isSuperAdmin && isPersonal));

              return (
                <div
                  key={preset.id}
                  className={`tc-preset-card${isCurrent ? " active" : ""}`}
                >
                  <div
                    role="button"
                    tabIndex={canSwitchPreset ? 0 : -1}
                    className="tc-preset-preview"
                    style={{
                      backgroundColor: previewTokens["--bg-canvas"],
                      borderColor: previewTokens["--border-default"],
                    }}
                    onClick={() => applyPresetSelection(preset.id, "auto")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        applyPresetSelection(preset.id, "auto");
                      }
                    }}
                  >
                    <div className="tc-preset-preview-top">
                      <span
                        className="tc-preset-preview-bar"
                        style={{ backgroundColor: previewTokens["--bg-surface"] }}
                      />
                      <span
                        className="tc-preset-preview-dot"
                        style={{ backgroundColor: previewTokens["--accent-default"] }}
                      />
                    </div>
                    <div className="tc-preset-preview-lines">
                      <div
                        className="tc-preset-preview-line"
                        style={{ width: "75%", backgroundColor: previewTokens["--text-primary"] }}
                      />
                      <div
                        className="tc-preset-preview-line"
                        style={{ width: "52%", backgroundColor: previewTokens["--text-muted"] }}
                      />
                    </div>
                  </div>

                  <div className="tc-preset-meta">
                    <div className="tc-preset-name-row">
                      <span className="tc-preset-name">{preset.name}</span>
                      <span className="tc-preset-badge">
                        {preset.isBuiltIn ? "Built-in" : isPackageCustom ? "Package" : "Personal"}
                      </span>
                    </div>
                    <div className="tc-preset-desc">{preset.description}</div>
                  </div>

                  <div className="tc-preset-actions">
                    <button
                      type="button"
                      className={`btn btn-sm ${isCurrent ? "btn-primary" : "btn-secondary"}`}
                      disabled={!canSwitchPreset}
                      onClick={() => applyPresetSelection(preset.id, "auto")}
                    >
                      {isSuperAdmin
                        ? targetPackage?.defaultPresetId === preset.id
                          ? "Package Default"
                          : "Set Default"
                        : isCurrent
                        ? "Active"
                        : "Apply"}
                    </button>
                    {canUseSeedBuilder ? (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          const editable =
                            (isSuperAdmin && isPackageCustom) || (!isSuperAdmin && isPersonal)
                              ? structuredClone(preset)
                              : makeEditableClone(preset);
                          setDraftPreset(editable);
                          setActiveTab("builder");
                        }}
                      >
                        Edit
                      </button>
                    ) : null}
                    {canDeleteThis ? (
                      <button
                        type="button"
                        className="btn btn-danger-light btn-sm"
                        onClick={() => {
                          if (isSuperAdmin) {
                            deletePackagePreset(effectiveTargetScopeId, preset.id);
                          } else {
                            deletePersonalPreset(preset.id);
                          }
                          showToast(`Deleted "${preset.name}".`, "info");
                        }}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* TAB 2: SEED BUILDER */}
      {activeTab === "builder" ? (
        <div className="tc-section">
          <div className="tc-section-head">
            <div>
              <h3 className="tc-section-title">OKLCH Seed Studio</h3>
              <p className="tc-section-desc">
                Paste colors in HEX, RGB, HSL, HWB, OKLAB, or OKLCH, or fine-tune perceptual seeds.
                WCAG contrast is solved automatically for both Light and Dark modes.
              </p>
            </div>
            {!draftPreset ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (isSuperAdmin) {
                    const dup = duplicatePackagePreset(effectiveTargetScopeId, workingPreset.id);
                    if (dup) showToast(`Added "${dup.name}" to package.`, "success");
                  } else {
                    const clone = makeEditableClone(workingPreset);
                    savePersonalPreset(clone);
                    setPersonalPreset(clone.id);
                    showToast(`Created personal preset "${clone.name}".`, "success");
                  }
                }}
              >
                Duplicate Current
              </button>
            ) : null}
          </div>

          <div
            className="tc-panel-card"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "12px",
            }}
          >
            <div className="tc-field">
              <label className="tc-field-label" htmlFor="tc-seed-name">
                Preset Name
              </label>
              <input
                id="tc-seed-name"
                type="text"
                className="form-input"
                value={workingPreset.name}
                onChange={(e) =>
                  startOrUpdateDraft((d) => ({ ...d, name: e.target.value }))
                }
              />
            </div>

            <div className="tc-field">
              <label className="tc-field-label" htmlFor="tc-seed-desc">
                Description
              </label>
              <input
                id="tc-seed-desc"
                type="text"
                className="form-input"
                value={workingPreset.description}
                onChange={(e) =>
                  startOrUpdateDraft((d) => ({ ...d, description: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="tc-studio-split">
            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {/* Brand Accent Seed */}
              <div className="tc-panel-card">
                <div className="tc-field-label">
                  <span>Brand Accent Color</span>
                  <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--text-muted)" }}>
                    Buttons, links, active states &amp; focus rings
                  </span>
                </div>

                <div className="tc-color-summary">
                  <span
                    className="tc-color-chip"
                    style={{ backgroundColor: accentHex }}
                    aria-hidden="true"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                      Selected Accent
                    </div>
                    <div className="tc-format-list">
                      <span>{accentFormats.hex}</span>
                      <span>{accentFormats.hsl}</span>
                      <span>{accentFormats.oklch}</span>
                    </div>
                  </div>
                </div>

                <ColorPasteControl
                  inputId="tc-accent-paste"
                  ariaLabel="Pick brand accent color"
                  currentHex={accentHex}
                  placeholder="#2563EB, hsl(217, 83%, 53%), oklch(0.55 0.18 255)"
                  presets={BRAND_SWATCHES}
                  onApplyColor={(css) => {
                    const seed = colorToAccentSeed(css);
                    if (!seed) return false;
                    startOrUpdateDraft(
                      (d) => ({
                        ...d,
                        seeds: { ...d.seeds, accent: seed },
                      }),
                      { clearOverrides: true }
                    );
                    return true;
                  }}
                />

                <div className="tc-builder-grid">
                  <div className="tc-field">
                    <label className="tc-field-label" htmlFor="tc-accent-hue">
                      <span>Accent Hue</span>
                      <code>{Math.round(workingPreset.seeds.accent.hue)}°</code>
                    </label>
                    <input
                      id="tc-accent-hue"
                      type="range"
                      className="tc-range"
                      min={0}
                      max={360}
                      step={1}
                      value={workingPreset.seeds.accent.hue}
                      onChange={(e) =>
                        startOrUpdateDraft(
                          (d) => ({
                            ...d,
                            seeds: {
                              ...d.seeds,
                              accent: { ...d.seeds.accent, hue: Number(e.target.value) },
                            },
                          }),
                          { clearOverrides: true }
                        )
                      }
                    />
                  </div>

                  <div className="tc-field">
                    <label className="tc-field-label" htmlFor="tc-accent-chroma">
                      <span>Accent Chroma</span>
                      <code>{workingPreset.seeds.accent.chroma.toFixed(3)}</code>
                    </label>
                    <input
                      id="tc-accent-chroma"
                      type="range"
                      className="tc-range"
                      min={0.02}
                      max={0.28}
                      step={0.005}
                      value={workingPreset.seeds.accent.chroma}
                      onChange={(e) =>
                        startOrUpdateDraft(
                          (d) => ({
                            ...d,
                            seeds: {
                              ...d.seeds,
                              accent: { ...d.seeds.accent, chroma: Number(e.target.value) },
                            },
                          }),
                          { clearOverrides: true }
                        )
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Neutral Base & Surfaces Seed */}
              <div className="tc-panel-card">
                <div className="tc-field-label">
                  <span>Neutral Base Color</span>
                  <span style={{ fontSize: "11px", fontWeight: 500, color: "var(--text-muted)" }}>
                    Tints canvases, cards, borders &amp; typography
                  </span>
                </div>

                <div className="tc-color-summary">
                  <span
                    className="tc-color-chip"
                    style={{ backgroundColor: neutralHex }}
                    aria-hidden="true"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-primary)" }}>
                      Selected Neutral Tint
                    </div>
                    <div className="tc-format-list">
                      <span>{neutralFormats.hex}</span>
                      <span>{neutralFormats.hsl}</span>
                      <span>{neutralFormats.oklch}</span>
                    </div>
                  </div>
                </div>

                <div className="tc-neutral-ramp" aria-label="Derived neutral ramp">
                  {[
                    { label: "Canvas", token: demoTokens["--bg-canvas"] },
                    { label: "Surface", token: demoTokens["--bg-surface"] },
                    { label: "Subtle", token: demoTokens["--bg-subtle"] },
                    { label: "Border", token: demoTokens["--border-default"] },
                    { label: "Ink", token: demoTokens["--text-primary"] },
                  ].map((step) => (
                    <div key={step.label} className="tc-neutral-step">
                      <span
                        className="tc-neutral-step-swatch"
                        style={{ backgroundColor: step.token }}
                      />
                      <span>{step.label}</span>
                    </div>
                  ))}
                </div>

                <ColorPasteControl
                  inputId="tc-neutral-paste"
                  ariaLabel="Pick neutral tint color"
                  currentHex={neutralHex}
                  placeholder="#64748B, hsl(215, 25%, 27%), oklch(0.48 0.02 250)"
                  presets={NEUTRAL_SWATCHES}
                  onApplyColor={(css) => {
                    const seed = colorToNeutralSeed(css);
                    if (!seed) return false;
                    startOrUpdateDraft(
                      (d) => ({
                        ...d,
                        seeds: { ...d.seeds, neutral: { ...d.seeds.neutral, ...seed } },
                      }),
                      { clearOverrides: true }
                    );
                    return true;
                  }}
                />

                <div className="tc-builder-grid">
                  <div className="tc-field">
                    <label className="tc-field-label" htmlFor="tc-neutral-hue">
                      <span>Neutral Tint Hue</span>
                      <code>{Math.round(workingPreset.seeds.neutral.hue)}°</code>
                    </label>
                    <input
                      id="tc-neutral-hue"
                      type="range"
                      className="tc-range"
                      min={0}
                      max={360}
                      step={1}
                      value={workingPreset.seeds.neutral.hue}
                      onChange={(e) =>
                        startOrUpdateDraft(
                          (d) => ({
                            ...d,
                            seeds: {
                              ...d.seeds,
                              neutral: { ...d.seeds.neutral, hue: Number(e.target.value) },
                            },
                          }),
                          { clearOverrides: true }
                        )
                      }
                    />
                  </div>

                  <div className="tc-field">
                    <label className="tc-field-label" htmlFor="tc-neutral-chroma">
                      <span>Neutral Saturation</span>
                      <code>{workingPreset.seeds.neutral.chroma.toFixed(3)}</code>
                    </label>
                    <input
                      id="tc-neutral-chroma"
                      type="range"
                      className="tc-range"
                      min={0}
                      max={0.06}
                      step={0.002}
                      value={workingPreset.seeds.neutral.chroma}
                      onChange={(e) =>
                        startOrUpdateDraft(
                          (d) => ({
                            ...d,
                            seeds: {
                              ...d.seeds,
                              neutral: { ...d.seeds.neutral, chroma: Number(e.target.value) },
                            },
                          }),
                          { clearOverrides: true }
                        )
                      }
                    />
                  </div>
                </div>

                <div className="tc-field">
                  <span className="tc-field-label">Contrast Level</span>
                  <div className="tc-seg-group">
                    {(["soft", "balanced", "crisp"] as ContrastLevel[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        className={`tc-seg-btn${
                          workingPreset.seeds.neutral.contrast === level ? " active" : ""
                        }`}
                        onClick={() =>
                          startOrUpdateDraft(
                            (d) => ({
                              ...d,
                              seeds: { ...d.seeds, neutral: { ...d.seeds.neutral, contrast: level } },
                            }),
                            { clearOverrides: true }
                          )
                        }
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Surface Geometry */}
              <div className="tc-panel-card">
                <div className="tc-builder-grid">
                  <div className="tc-field">
                    <span className="tc-field-label">Corner Radius</span>
                    <div className="tc-seg-group">
                      {(["sharp", "rounded", "pill"] as RadiusStyle[]).map((rad) => (
                        <button
                          key={rad}
                          type="button"
                          className={`tc-seg-btn${
                            workingPreset.seeds.surfaceStyle.radius === rad ? " active" : ""
                          }`}
                          onClick={() =>
                            startOrUpdateDraft(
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
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tc-field">
                    <span className="tc-field-label">Elevation Shadows</span>
                    <div className="tc-seg-group">
                      {(["flat", "subtle", "elevated"] as ShadowStyle[]).map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          className={`tc-seg-btn${
                            workingPreset.seeds.surfaceStyle.shadow === sh ? " active" : ""
                          }`}
                          onClick={() =>
                            startOrUpdateDraft(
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
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tc-field">
                    <span className="tc-field-label">Border Emphasis</span>
                    <div className="tc-seg-group">
                      {(["subtle", "normal", "strong"] as BorderEmphasis[]).map((be) => (
                        <button
                          key={be}
                          type="button"
                          className={`tc-seg-btn${
                            workingPreset.seeds.surfaceStyle.borderEmphasis === be ? " active" : ""
                          }`}
                          onClick={() =>
                            startOrUpdateDraft(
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
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <SeedLiveDemo
              preset={seedDemoPreset}
              mode={effectiveDemoMode}
              onModeChange={setDemoMode}
              tokens={demoTokens}
            />
          </div>

          {draftPreset ? (
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setDraftPreset(null);
                }}
              >
                Discard Draft
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleSaveDraft("as-copy")}
              >
                Save as New Preset
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleSaveDraft("update-or-create")}
              >
                {isSuperAdmin ? "Save to Package" : "Save & Apply"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 3: WORKSPACE & ROUTE RULES */}
      {activeTab === "rules" ? (
        <div className="tc-section">
          <div className="tc-section-head">
            <div>
              <h3 className="tc-section-title">
                {isSuperAdmin ? "Package Workspace Rules" : "Personal Workspace Rules"}
              </h3>
              <p className="tc-section-desc">
                Priority: Exact path &gt; Workspace slug &gt; Route prefix &gt; Package default.
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  handleToggleAllWorkspaceRules(
                    isSuperAdmin ? !anyRuleEnabled : !personalOverride.useCustomRules
                  )
                }
              >
                {isSuperAdmin
                  ? anyRuleEnabled
                    ? "Disable Workspace Rules"
                    : "Enable Workspace Rules"
                  : personalOverride.useCustomRules
                  ? "Use Package Defaults"
                  : "Enable Personal Rules"}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  if (isSuperAdmin) {
                    resetPackageRules(effectiveTargetScopeId);
                    showToast("Restored default workspace rules for this package.", "info");
                  } else {
                    setUsePersonalRules(false);
                    showToast("Reverted to package workspace defaults.", "info");
                  }
                }}
              >
                Reset Defaults
              </button>
            </div>
          </div>

          <div className="tc-rules-list">
            {displayedRules.map((rule) => {
              const isMatched = !isSuperAdmin && matchedRule?.id === rule.id;
              return (
                <div key={rule.id} className={`tc-rule-row${isMatched ? " matched" : ""}`}>
                  <div className="tc-rule-info">
                    <div className="tc-rule-title">
                      <span>{rule.label}</span>
                      {isMatched ? <span className="tc-preset-badge">Active Here</span> : null}
                    </div>
                    <div className="tc-rule-pattern">
                      {rule.matchType}: {rule.pattern}
                    </div>
                  </div>

                  <select
                    className="form-select"
                    aria-label={`Preset for ${rule.label}`}
                    value={rule.presetId}
                    onChange={(e) => {
                      const nextRule = { ...rule, presetId: e.target.value };
                      if (isSuperAdmin) {
                        upsertPackageRule(effectiveTargetScopeId, nextRule);
                      } else {
                        upsertPersonalRule(nextRule);
                      }
                    }}
                  >
                    {displayedPresets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${rule.enabled ? "btn-primary" : "btn-secondary"}`}
                      onClick={() => {
                        if (isSuperAdmin) {
                          togglePackageRule(effectiveTargetScopeId, rule.id);
                        } else {
                          togglePersonalRule(rule.id);
                        }
                      }}
                    >
                      {rule.enabled ? "On" : "Off"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-light btn-sm"
                      onClick={() => {
                        if (isSuperAdmin) {
                          deletePackageRule(effectiveTargetScopeId, rule.id);
                        } else {
                          deletePersonalRule(rule.id);
                        }
                      }}
                      title="Delete rule"
                    >
                      ×
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form className="tc-panel-card" onSubmit={handleAddRule}>
            <div className="tc-section-title">Add Custom Route or Workspace Rule</div>
            <div className="tc-rule-add-grid">
              <div className="tc-field">
                <label className="tc-field-label" htmlFor="tc-rule-label">
                  Label
                </label>
                <input
                  id="tc-rule-label"
                  className="form-input"
                  placeholder="e.g. Tenant Settings"
                  value={newRuleLabel}
                  onChange={(e) => setNewRuleLabel(e.target.value)}
                />
              </div>
              <div className="tc-field">
                <label className="tc-field-label" htmlFor="tc-rule-type">
                  Match Type
                </label>
                <select
                  id="tc-rule-type"
                  className="form-select"
                  value={newRuleType}
                  onChange={(e) => setNewRuleType(e.target.value as RuleMatchType)}
                >
                  <option value="workspace">workspace</option>
                  <option value="prefix">prefix</option>
                  <option value="exact">exact</option>
                </select>
              </div>
              <div className="tc-field">
                <label className="tc-field-label" htmlFor="tc-rule-pattern">
                  Pattern
                </label>
                <input
                  id="tc-rule-pattern"
                  className="form-input"
                  placeholder={newRuleType === "workspace" ? "office" : "/tenant/sst"}
                  value={newRulePattern}
                  onChange={(e) => setNewRulePattern(e.target.value)}
                />
              </div>
              <div className="tc-field">
                <label className="tc-field-label" htmlFor="tc-rule-preset">
                  Preset
                </label>
                <select
                  id="tc-rule-preset"
                  className="form-select"
                  value={newRulePresetId || workingPreset.id}
                  onChange={(e) => setNewRulePresetId(e.target.value)}
                >
                  {displayedPresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Add Rule
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* TAB 4: FULL TOKENS, WCAG AUDIT & PORTABILITY */}
      {activeTab === "tokens" ? (
        <div className="tc-section">
          <div className="tc-section-head">
            <div>
              <h3 className="tc-section-title">
                Semantic Tokens &amp; WCAG Audit ({workingPreset.name})
              </h3>
              <p className="tc-section-desc">
                Inspect or override individual Tier 2 tokens per mode and verify WCAG contrast.
              </p>
            </div>
          </div>

          <div className="tc-studio-split">
            <div style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: 0 }}>
              <div className="tc-audit-grid">
                {contrastAudit.map((item) => (
                  <div key={item.id} className="tc-audit-card">
                    <div>
                      <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{item.label}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                        {item.ratio}:1 (target ≥ {item.target}:1)
                      </div>
                    </div>
                    <span className={`tc-audit-grade ${item.pass ? "pass" : "fail"}`}>
                      {item.grade}
                    </span>
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                <input
                  type="search"
                  className="form-input"
                  style={{ flex: "1 1 200px" }}
                  placeholder="Search token (e.g. --bg-surface, --accent)"
                  value={tokenSearch}
                  onChange={(e) => setTokenSearch(e.target.value)}
                />
                <select
                  className="form-select"
                  style={{ width: "auto" }}
                  aria-label="Filter token group"
                  value={tokenGroup}
                  onChange={(e) =>
                    setTokenGroup(e.target.value as "All" | SemanticTokenMeta["group"])
                  }
                >
                  {TOKEN_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="tc-token-list">
                {filteredTokenMeta.map((meta) => {
                  const val = workingTokens[meta.key];
                  const isOverridden = Boolean(currentOverrides[meta.key]);
                  const hexPreview =
                    meta.kind === "color"
                      ? toHexForColorInput(val, oklchToHex(0.55, 0.15, 255))
                      : "#000000";

                  return (
                    <div key={meta.key} className="tc-token-row">
                      <div>
                        <div className="tc-token-key">{meta.key}</div>
                        <div className="tc-token-label">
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
                            startOrUpdateDraft((d) => ({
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
                        <div className="tc-color-row">
                          <input
                            type="text"
                            className="form-input"
                            style={{ fontFamily: "var(--font-mono)", fontSize: "12px" }}
                            value={val}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              startOrUpdateDraft((d) => ({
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
                        </div>
                      )}

                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!isOverridden}
                        onClick={() =>
                          startOrUpdateDraft((d) => {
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
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <SeedLiveDemo
              preset={workingPreset}
              mode={effectiveInspectMode}
              onModeChange={setInspectMode}
              tokens={workingTokens}
            />
          </div>

          {/* Portability JSON Import/Export & Reset */}
          <div className="tc-panel-card">
            <div className="tc-section-head">
              <div className="tc-section-title">JSON Preset Portability &amp; Reset</div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyExportJson}
                >
                  Export Current JSON
                </button>
                <button
                  type="button"
                  className="btn btn-danger-light btn-sm"
                  onClick={handleResetAll}
                >
                  Reset All Theme Data
                </button>
              </div>
            </div>

            <textarea
              className="tc-json-box"
              placeholder='Paste exported preset JSON ("thememachine.preset.v1") here to import...'
              value={importText}
              onChange={(e) => {
                setImportText(e.target.value);
                if (importError) setImportError(null);
              }}
            />

            {importError ? <div className="tc-inline-error">{importError}</div> : null}

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!importText.trim()}
                onClick={handleImportJson}
              >
                Import Preset JSON
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {!mounted ? null : null}
    </div>
  );
}
