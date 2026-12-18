"use client";

import React, { useMemo, useState } from "react";
import { useCan } from "@/components/providers/AccessProvider";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  AccessDenied,
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  QrewIcon,
  Stack,
} from "@/components/ui";
import {
  getDefaultOfficeThemeDefault,
  resolveEffectiveOfficeTheme,
} from "@/lib/office-theme";
import { useTerms } from "@/lib/terms";
import {
  createDefaultThemePackage,
  getBundledPresetsForPackage,
  getEffectiveTenantFeatures,
} from "@/lib/theme-governance";
import type { ColorModePreference } from "@/theme";
import {
  OfficeThemePreviewCard,
  getPresetPreviewVars,
  labelForColorMode,
  type ThemePreviewMode,
} from "./OfficeThemePreviewCard";
import styles from "./OfficeThemeView.module.css";

const MODE_OPTIONS: Array<{ value: ColorModePreference | null; label: string }> = [
  { value: null, label: "Use package default" },
  { value: "auto", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function OfficeThemeView({
  tenantId,
  officeId,
  officeName,
}: {
  tenantId: string;
  officeId: string;
  officeName?: string;
}) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const {
    theme,
    adminConfig,
    tenants,
    officeDefaultsStore,
    setOfficeThemeDefault,
    resetOfficeThemeDefault,
  } = useQrewTheme();

  const scope = { type: "office" as const, tenantId, officeId };
  const canUpdateSettings = useCan("office.settings.update", scope).allowed;
  const canManagePlatform = useCan("platform.office.manage", scope).allowed;
  const allowed = canUpdateSettings || canManagePlatform;

  const tenant = useMemo(
    () => tenants.find((item) => item.id === tenantId) ?? null,
    [tenants, tenantId]
  );

  const activePackage = useMemo(
    () =>
      tenant
        ? adminConfig.packages[tenant.id] ?? createDefaultThemePackage(tenant.id, tenant.plan)
        : createDefaultThemePackage(tenantId),
    [adminConfig.packages, tenant, tenantId]
  );

  const bundledPresets = useMemo(
    () => getBundledPresetsForPackage(activePackage),
    [activePackage]
  );

  const effectiveFeatures = useMemo(
    () => getEffectiveTenantFeatures(tenant, activePackage).features,
    [tenant, activePackage]
  );

  const savedOfficeDefault = useMemo(
    () => officeDefaultsStore.byOfficeId[officeId] ?? getDefaultOfficeThemeDefault(),
    [officeDefaultsStore.byOfficeId, officeId]
  );

  const selection = useMemo(
    () =>
      resolveEffectiveOfficeTheme({
        bundledPresets,
        packageDefaultPresetId: activePackage.defaultPresetId,
        packageDefaultMode: activePackage.defaultMode,
        allowModeSwitch: effectiveFeatures.allowModeSwitch,
        officeDefault: savedOfficeDefault,
      }),
    [bundledPresets, activePackage.defaultPresetId, activePackage.defaultMode, effectiveFeatures.allowModeSwitch, savedOfficeDefault]
  );

  const [draftPresetId, setDraftPresetId] = useState<string | null>(
    savedOfficeDefault.presetId
  );
  const [draftMode, setDraftMode] = useState<ColorModePreference | null>(
    savedOfficeDefault.defaultMode
  );
  const [previewModeOverride, setPreviewModeOverride] = useState<ThemePreviewMode | null>(null);

  const hasSinglePreset = bundledPresets.length <= 1;
  const allowModeSwitch = effectiveFeatures.allowModeSwitch;

  const resolvedDraftPreset = useMemo(() => {
    const id = draftPresetId ?? selection.effectivePackagePresetId;
    return (
      bundledPresets.find((p) => p.id === id) ??
      bundledPresets.find((p) => p.id === selection.effectivePackagePresetId) ??
      bundledPresets[0]
    );
  }, [bundledPresets, draftPresetId, selection.effectivePackagePresetId]);

  const effectivePreviewMode: ThemePreviewMode = useMemo(() => {
    if (previewModeOverride) return previewModeOverride;
    const chosenMode = draftMode ?? activePackage.defaultMode;
    if (chosenMode === "light" || chosenMode === "dark") return chosenMode;
    return theme.resolvedMode === "dark" ? "dark" : "light";
  }, [previewModeOverride, draftMode, activePackage.defaultMode, theme.resolvedMode]);

  const isDirty =
    draftPresetId !== savedOfficeDefault.presetId ||
    draftMode !== savedOfficeDefault.defaultMode;

  const hasCustomOfficeChoice = Boolean(
    savedOfficeDefault.presetId || savedOfficeDefault.defaultMode
  );

  if (!allowed) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title="Theme"
          description={`Choose the default appearance for this ${t.office} within the delivered Theme Package.`}
        />
        <AccessDenied reason="no-grant" />
      </Stack>
    );
  }

  if (bundledPresets.length === 0) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title="Theme"
          description={`Choose the default appearance for this ${t.office} within the delivered Theme Package.`}
        />
        <EmptyState
          variant="card"
          icon="layers"
          title="No bundled presets available"
          description={`This ${t.tenant}'s delivered Theme Package does not include any presets yet. Contact your platform administrator.`}
        />
      </Stack>
    );
  }

  const handleSave = () => {
    const validPresetId =
      draftPresetId && bundledPresets.some((p) => p.id === draftPresetId)
        ? draftPresetId
        : null;
    const validMode = allowModeSwitch ? draftMode : null;
    setOfficeThemeDefault(officeId, {
      presetId: validPresetId,
      defaultMode: validMode,
    });
    showToast(`${t.Office} theme saved for ${officeName || `this ${t.office}`}.`, "success");
  };

  const handleReset = () => {
    resetOfficeThemeDefault(officeId);
    setDraftPresetId(null);
    setDraftMode(null);
    showToast(
      `Reset to package default. ${officeName || `This ${t.office}`} now inherits the ${t.tenant} Theme Package default.`,
      "info"
    );
  };

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title="Theme"
        description={`Pick this ${t.office}'s default preset and color mode from ${tenant?.name ?? `this ${t.tenant}`}'s delivered Theme Package. Users can still set a personal override in Profile → Appearance when allowed.`}
        actions={
          hasCustomOfficeChoice ? (
            <Button variant="secondary" size="sm" onClick={handleReset}>
              Reset to package default
            </Button>
          ) : undefined
        }
      />

      {selection.isSelectedPresetMissing && (
        <Alert
          variant="warning"
          title="Previously selected preset was removed from the package"
          description={`This ${t.office} is currently falling back to the package default preset. Save a new selection or reset to clear this warning.`}
        />
      )}

      {hasSinglePreset && (
        <Alert
          variant="info"
          title="Only one preset is bundled"
          description={`This ${t.tenant}'s delivered Theme Package includes a single preset, so there is nothing else to choose.`}
        />
      )}

      <Card>
        <CardHeader className={styles.cardHeader}>
          <CardTitle>Bundled presets</CardTitle>
          <CardDescription>
            Choose from the presets delivered in this {t.tenant}&apos;s Theme Package. Editing
            presets or package permissions is managed by Qrew Super Admin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className={styles.presetGrid} role="radiogroup" aria-label={`${t.Office} default theme preset`}>
            {bundledPresets.map((preset) => {
              const isPackageDefault = preset.id === selection.effectivePackagePresetId;
              const isSelected =
                draftPresetId === preset.id ||
                (!draftPresetId && preset.id === selection.effectivePackagePresetId);
              const previewColors = getPresetPreviewVars(preset, effectivePreviewMode);

              return (
                <Button
                  key={preset.id}
                  type="button"
                  variant="ghost"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={hasSinglePreset}
                  className={`${styles.presetCard} ${isSelected ? styles.presetCardSelected : ""}`}
                  style={{
                    "--local-preview-canvas": previewColors.canvas,
                    "--local-preview-surface": previewColors.surface,
                    "--local-preview-border": previewColors.border,
                    "--local-preview-accent": previewColors.accent,
                    "--local-preview-on-accent": previewColors.onAccent,
                    "--local-preview-text": previewColors.text,
                    "--local-preview-muted": previewColors.muted,
                  }}
                  onClick={() =>
                    setDraftPresetId(
                      preset.id === selection.effectivePackagePresetId ? null : preset.id
                    )
                  }
                >
                  <div className={styles.swatchFrame} aria-hidden="true">
                    <div className={styles.swatchTop}>
                      <span className={styles.swatchAccentPill}>Aa</span>
                      <span className={styles.swatchDotRow}>
                        <span className={`${styles.swatchDot} ${styles.swatchDotAccent}`} />
                        <span className={styles.swatchDot} />
                        <span className={styles.swatchDot} />
                      </span>
                    </div>
                    <div className={styles.swatchSurface}>
                      <span className={styles.swatchLinePrimary} />
                      <span className={styles.swatchLineMuted} />
                    </div>
                  </div>

                  <div className={styles.presetMeta}>
                    <div className={styles.presetTitleRow}>
                      <span className={styles.presetName}>{preset.name}</span>
                      {isSelected && <QrewIcon name="check" size={14} />}
                    </div>
                    {preset.description && (
                      <p className={styles.presetDesc}>{preset.description}</p>
                    )}
                    <div className={styles.badgeRow}>
                      {isPackageDefault && (
                        <Badge variant="neutral">Package default</Badge>
                      )}
                      {isSelected && (
                        <Badge variant="info">
                          {draftPresetId ? `${t.Office} default` : "Active"}
                        </Badge>
                      )}
                    </div>
                  </div>
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className={styles.cardHeader}>
          <CardTitle>Default color mode</CardTitle>
          <CardDescription>
            {allowModeSwitch
              ? `Applies to ${t.members} in this ${t.office} who have not set a personal mode override. Package default is ${labelForColorMode(activePackage.defaultMode)}.`
              : `This ${t.tenant}'s delivered Theme Package locks color mode switching, so the package default (${labelForColorMode(activePackage.defaultMode)}) is used.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className={styles.modeRow} role="radiogroup" aria-label={`${t.Office} default color mode`}>
            {MODE_OPTIONS.map((option) => {
              const isSelected = (allowModeSwitch ? draftMode : null) === option.value;
              return (
                <Button
                  key={option.value ?? "inherit"}
                  type="button"
                  variant={isSelected ? "primary" : "secondary"}
                  size="sm"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={!allowModeSwitch}
                  className={styles.modeOption}
                  onClick={() => setDraftMode(option.value)}
                >
                  {option.label}
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {resolvedDraftPreset && (
        <OfficeThemePreviewCard
          preset={resolvedDraftPreset}
          previewMode={effectivePreviewMode}
          selectedMode={draftMode ?? activePackage.defaultMode}
          officeName={officeName}
          onChangePreviewMode={setPreviewModeOverride}
        />
      )}

      <div className={styles.actionBar}>
        <Badge variant="neutral">
          Mock mode only — not yet synced to Qrew backend
        </Badge>
        <div className={styles.actionGroup}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!isDirty}
            onClick={() => {
              setDraftPresetId(savedOfficeDefault.presetId);
              setDraftMode(savedOfficeDefault.defaultMode);
            }}
          >
            Discard changes
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={!isDirty && !selection.isSelectedPresetMissing}
            onClick={handleSave}
          >
            Save {t.office} theme
          </Button>
        </div>
      </div>
    </Stack>
  );
}
