"use client";

import React, { useState } from "react";
import { Alert, Badge, Button, Card, Checkbox, Input, Select, Stack } from "@/components/ui";
import type {
  TenantThemePackageDto,
  ThemeFeatureFlagsDto,
  UpdateTenantThemePackageRequest,
} from "@/contracts";
import { THEME_FEATURE_OPTIONS, getPlanDefaultThemeFeatures } from "@/lib/theme-governance";
import styles from "./SuperAdminThemeSettingsView.module.css";
import { useTerms } from "@/lib/terms";

export function ThemeFeatureAccessSection({
  planKey,
  pkg,
  saving,
  onSave,
}: {
  planKey: string;
  pkg: TenantThemePackageDto;
  saving: boolean;
  onSave: (body: UpdateTenantThemePackageRequest) => Promise<void>;
}) {
  const terms = useTerms();
  const [accessMode, setAccessMode] = useState<"plan-default" | "custom">(pkg.featureAccessMode);
  const [grantType, setGrantType] = useState<"permanent" | "temporary">(pkg.grantType);
  const [grantExpiresAt, setGrantExpiresAt] = useState(pkg.grantExpiresAt ?? "");
  const [grantNote, setGrantNote] = useState(pkg.grantNote ?? "");
  const [customFeatures, setCustomFeatures] = useState<ThemeFeatureFlagsDto>(pkg.customFeatures);

  const planDefaults = getPlanDefaultThemeFeatures(planKey);
  const displayedFlags = accessMode === "plan-default" ? planDefaults : customFeatures;

  const handleSaveFeatures = (e: React.FormEvent) => {
    e.preventDefault();
    void onSave({
      includedBuiltInIds: pkg.includedBuiltInIds,
      packagePresets: pkg.packagePresets,
      defaultPresetId: pkg.defaultPresetId,
      defaultMode: pkg.defaultMode,
      useWorkspaceRules: pkg.useWorkspaceRules,
      workspaceRules: pkg.workspaceRules,
      featureAccessMode: accessMode,
      grantType,
      grantExpiresAt: grantType === "temporary" ? grantExpiresAt.trim() || null : null,
      grantNote: grantNote.trim() || null,
      customFeatures,
    });
  };

  return (
    <Card>
      <form onSubmit={handleSaveFeatures}>
        <Stack gap="4">
          <div className={styles.cardHeaderRow}>
            <strong>Profile Appearance Permissions</strong>
            <Badge variant={pkg.overrideExpired ? "warning" : "neutral"}>
              {pkg.overrideExpired
                ? "Override Expired"
                : accessMode === "plan-default"
                  ? "Plan Default"
                  : "Custom"}
            </Badge>
          </div>
          {pkg.overrideExpired ? (
            <Alert
              variant="warning"
              title="Temporary override expired"
              description={`This ${terms.tenant}'s temporary feature grant has expired and has fallen back to its plan defaults.`}
            />
          ) : null}

          <div className={styles.grantRow}>
            <Select
              label="Feature Access Mode"
              value={accessMode}
              onChange={(e) => setAccessMode(e.target.value as "plan-default" | "custom")}
              options={[
                { value: "plan-default", label: `Use Plan Default (${planKey || "Enterprise"})` },
                { value: "custom", label: `Custom ${terms.Tenant} Override` },
              ]}
            />
            {accessMode === "custom" ? (
              <Select
                label="Grant Type"
                value={grantType}
                onChange={(e) => setGrantType(e.target.value as "permanent" | "temporary")}
                options={[
                  { value: "permanent", label: "Permanent Override" },
                  { value: "temporary", label: "Temporary Override (With End Date)" },
                ]}
              />
            ) : null}
          </div>

          {accessMode === "custom" && grantType === "temporary" ? (
            <div className={styles.grantRow}>
              <Input
                label="Override End Date"
                type="date"
                required
                value={grantExpiresAt}
                onChange={(e) => setGrantExpiresAt(e.target.value)}
              />
              <Input
                label="Grant Note"
                placeholder="Optional reason for temporary override"
                value={grantNote}
                onChange={(e) => setGrantNote(e.target.value)}
              />
            </div>
          ) : null}

          <div className={styles.featureGrid}>
            {THEME_FEATURE_OPTIONS.map((opt) => (
              <div key={opt.key} className={styles.featureRow}>
                <Checkbox
                  label={opt.label}
                  description={opt.description}
                  checked={displayedFlags[opt.key]}
                  disabled={saving || accessMode === "plan-default"}
                  onChange={(e) =>
                    setCustomFeatures((prev) => ({ ...prev, [opt.key]: e.target.checked }))
                  }
                />
              </div>
            ))}
          </div>

          <div className={styles.actionsRow}>
            <Button type="submit" variant="primary" loading={saving}>
              Save Feature Permissions
            </Button>
          </div>
        </Stack>
      </form>
    </Card>
  );
}
