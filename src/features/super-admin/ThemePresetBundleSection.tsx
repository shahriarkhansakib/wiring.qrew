"use client";

import React, { useState } from "react";
import { Badge, Button, Card, Checkbox, Stack } from "@/components/ui";
import type { TenantThemePackageDto, UpdateTenantThemePackageRequest } from "@/contracts";
import { QREW_ALL_BUILTIN_PRESETS, QREW_WORKSPACE_PRESETS } from "@/lib/theme-config";
import styles from "./SuperAdminThemeSettingsView.module.css";

const CORE_PRESET_IDS = new Set(QREW_WORKSPACE_PRESETS.map((p) => p.id));

export function ThemePresetBundleSection({
  pkg,
  saving,
  onSave,
}: {
  pkg: TenantThemePackageDto;
  saving: boolean;
  onSave: (body: UpdateTenantThemePackageRequest) => Promise<void>;
}) {
  const [libraryExpanded, setLibraryExpanded] = useState(false);

  const visibleBuiltIns = libraryExpanded
    ? QREW_ALL_BUILTIN_PRESETS
    : QREW_ALL_BUILTIN_PRESETS.filter((p) => CORE_PRESET_IDS.has(p.id));

  const toggleBuiltIn = (presetId: string, checked: boolean) => {
    const currentSet = new Set(pkg.includedBuiltInIds);
    if (checked) {
      currentSet.add(presetId);
    } else {
      currentSet.delete(presetId);
    }
    const nextIds = Array.from(currentSet);
    if (nextIds.length === 0 && pkg.packagePresets.length === 0) {
      return;
    }
    const nextDefault =
      pkg.defaultPresetId &&
      (nextIds.includes(pkg.defaultPresetId) ||
        pkg.packagePresets.some((p) => p.id === pkg.defaultPresetId))
        ? pkg.defaultPresetId
        : null;

    void onSave({
      includedBuiltInIds: nextIds,
      packagePresets: pkg.packagePresets,
      defaultPresetId: nextDefault,
      defaultMode: pkg.defaultMode,
      useWorkspaceRules: pkg.useWorkspaceRules,
      workspaceRules: pkg.workspaceRules,
      featureAccessMode: pkg.featureAccessMode,
      grantType: pkg.grantType,
      grantExpiresAt: pkg.grantExpiresAt ?? null,
      grantNote: pkg.grantNote ?? null,
      customFeatures: pkg.customFeatures,
    });
  };

  return (
    <Card>
      <Stack gap="3">
        <div className={styles.cardHeaderRow}>
          <strong>Bundled Built-in Presets</strong>
          <div className={styles.actionsRow}>
            <Badge variant="neutral">{pkg.includedBuiltInIds.length} selected</Badge>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setLibraryExpanded((prev) => !prev)}
            >
              {libraryExpanded ? "Show Core Presets" : "Show All Library Presets"}
            </Button>
          </div>
        </div>
        <div className={styles.presetGrid}>
          {visibleBuiltIns.map((preset) => {
            const included = pkg.includedBuiltInIds.includes(preset.id);
            const isLastPreset =
              included && pkg.includedBuiltInIds.length === 1 && pkg.packagePresets.length === 0;
            return (
              <div key={preset.id} className={styles.presetItem}>
                <Checkbox
                  label={preset.name}
                  checked={included}
                  disabled={saving || isLastPreset}
                  onChange={(e) => toggleBuiltIn(preset.id, e.target.checked)}
                />
                {pkg.defaultPresetId === preset.id ? <Badge variant="info">Default</Badge> : null}
              </div>
            );
          })}
        </div>
      </Stack>
    </Card>
  );
}
