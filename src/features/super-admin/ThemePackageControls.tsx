"use client";

import React, { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DescriptionList,
  Select,
  Stack,
} from "@/components/ui";
import type {
  PlatformTenantListItemDto,
  TenantThemePackageDto,
  ThemeColorMode,
  UpdateTenantThemePackageRequest,
} from "@/contracts";
import { QREW_ALL_BUILTIN_PRESETS } from "@/lib/theme-config";
import styles from "./SuperAdminThemeSettingsView.module.css";
import { useTerms } from "@/lib/terms";

const MODE_OPTIONS: Array<{ value: ThemeColorMode; label: string }> = [
  { value: "auto", label: "System (Auto)" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function toUpdatePayload(pkg: TenantThemePackageDto): UpdateTenantThemePackageRequest {
  return {
    includedBuiltInIds: pkg.includedBuiltInIds,
    packagePresets: pkg.packagePresets,
    defaultPresetId: pkg.defaultPresetId,
    defaultMode: pkg.defaultMode,
    useWorkspaceRules: pkg.useWorkspaceRules,
    workspaceRules: pkg.workspaceRules,
    featureAccessMode: pkg.featureAccessMode,
    grantType: pkg.grantType,
    grantExpiresAt: pkg.grantExpiresAt ?? null,
    grantNote: pkg.grantNote ?? null,
    customFeatures: pkg.customFeatures,
  };
}

export function ThemePackageControls({
  tenants,
  activeTenant,
  pkg,
  saving,
  onSelectTenant,
  onSave,
  onReset,
}: {
  tenants: PlatformTenantListItemDto[];
  activeTenant: PlatformTenantListItemDto;
  pkg: TenantThemePackageDto;
  saving: boolean;
  onSelectTenant: (tenantId: string) => void;
  onSave: (body: UpdateTenantThemePackageRequest) => Promise<void>;
  onReset: () => Promise<void>;
}) {
  const terms = useTerms();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const tenantOptions = useMemo(
    () =>
      tenants.map((t) => ({
        value: t.id,
        label: `${t.name} (${t.planKey || "Enterprise"})`,
      })),
    [tenants]
  );

  const bundledPresets = useMemo(() => {
    const builtInSet = new Set(pkg.includedBuiltInIds);
    const builtIns = QREW_ALL_BUILTIN_PRESETS.filter((p) => builtInSet.has(p.id)).map((p) => ({
      id: p.id,
      name: p.name,
    }));
    const custom = pkg.packagePresets.map((p) => ({ id: p.id, name: p.name }));
    return [...builtIns, ...custom];
  }, [pkg.includedBuiltInIds, pkg.packagePresets]);

  const defaultPresetOptions = useMemo(
    () => [
      { value: "", label: "Workspace Default" },
      ...bundledPresets.map((p) => ({ value: p.id, label: p.name })),
    ],
    [bundledPresets]
  );

  const resolvedDefaultName = pkg.defaultPresetId
    ? bundledPresets.find((p) => p.id === pkg.defaultPresetId)?.name || pkg.defaultPresetId
    : "Workspace Default";

  const defaultModeLabel =
    pkg.defaultMode === "light" ? "Light" : pkg.defaultMode === "dark" ? "Dark" : "System";

  return (
    <div className={styles.topGrid}>
      <Card>
        <Stack gap="4">
          <div className={styles.cardHeaderRow}>
            <strong>Target {terms.Tenant} &amp; Defaults</strong>
            <Badge variant="mono">{activeTenant.slug}</Badge>
          </div>
          <Select
            label={`Customer ${terms.Tenant}`}
            value={activeTenant.id}
            onChange={(e) => onSelectTenant(e.target.value)}
            options={tenantOptions}
          />
          <div className={styles.controlsGrid}>
            <Select
              label="Default Preset"
              value={pkg.defaultPresetId ?? ""}
              disabled={saving}
              onChange={(e) => {
                const nextDefault = e.target.value || null;
                void onSave({ ...toUpdatePayload(pkg), defaultPresetId: nextDefault });
              }}
              options={defaultPresetOptions}
            />
            <Select
              label="Default Color Mode"
              value={pkg.defaultMode}
              disabled={saving}
              onChange={(e) => {
                void onSave({
                  ...toUpdatePayload(pkg),
                  defaultMode: e.target.value as ThemeColorMode,
                });
              }}
              options={MODE_OPTIONS}
            />
          </div>
        </Stack>
      </Card>

      <Card>
        <Stack gap="4">
          <div className={styles.cardHeaderRow}>
            <strong>Delivered Package Summary</strong>
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => setConfirmResetOpen(true)}
            >
              Reset to Defaults
            </Button>
          </div>
          <DescriptionList
          items={[
            { label: terms.Tenant, value: activeTenant.name },
            { label: "Plan Tier", value: activeTenant.planKey || "Enterprise" },
            { label: "Bundled Presets", value: `${bundledPresets.length} preset(s)` },
            { label: "Default Preset", value: resolvedDefaultName },
            { label: "Default Mode", value: defaultModeLabel },
            {
              label: "Feature Access",
              value:
                pkg.featureAccessMode === "plan-default"
                  ? "Plan Default"
                  : pkg.overrideExpired
                    ? "Custom (Expired -> Plan Default)"
                    : `Custom (${pkg.grantType})`,
            },
          ]}
        />
        </Stack>
      </Card>

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Reset Theme Package"
        description={`Reset ${activeTenant.name}'s theme package back to plan defaults?`}
        confirmLabel="Reset Package"
        variant="danger"
        loading={saving}
        onConfirm={() => {
          void onReset().then(() => setConfirmResetOpen(false));
        }}
      />
    </div>
  );
}
