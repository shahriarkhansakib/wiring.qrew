"use client";

import React, { useState } from "react";
import { isApiError, useUpdatePlatformTenantBrand } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Section, Stack } from "@/components/ui";
import type { TenantBrandDto } from "@/contracts";
import styles from "./PlatformTenantDomainsTab.module.css";

interface PlatformTenantBrandingSectionProps {
  readonly tenantId: string;
  readonly fallbackName: string;
  readonly brand: TenantBrandDto;
  readonly canManage: boolean;
}

export function PlatformTenantBrandingSection({
  tenantId,
  fallbackName,
  brand,
  canManage,
}: PlatformTenantBrandingSectionProps) {
  const { showToast } = useUiFeedback();
  const [displayName, setDisplayName] = useState(brand.displayName);
  const [logoUrl, setLogoUrl] = useState(brand.logoUrl ?? "");
  const [iconUrl, setIconUrl] = useState(brand.iconUrl ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const updateMutation = useUpdatePlatformTenantBrand(tenantId);

  const previewName = displayName.trim() || fallbackName;
  const previewLogo = logoUrl.trim() || null;
  const previewIcon = iconUrl.trim() || null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    setFormError(null);
    setFieldErrors({});

    try {
      await updateMutation.mutateAsync({
        displayName: displayName.trim() ? displayName.trim() : null,
        logoUrl: logoUrl.trim() ? logoUrl.trim() : null,
        iconUrl: iconUrl.trim() ? iconUrl.trim() : null,
      });
      showToast("Branding saved.", "success");
    } catch (err) {
      if (isApiError(err)) {
        const nextFieldErrors: Record<string, string> = {};
        for (const d of err.details ?? []) {
          if (d.field && !nextFieldErrors[d.field]) nextFieldErrors[d.field] = d.message;
        }
        setFieldErrors(nextFieldErrors);
        setFormError(Object.keys(nextFieldErrors).length === 0 ? err.message : null);
      } else {
        setFormError("Could not save branding.");
      }
    }
  }

  return (
    <Section title="Branding">
      <Stack gap="4">
        <div className={styles.brandPreview} data-testid="platform-brand-preview">
          <div className={styles.brandPreviewIdentity}>
            <span className={styles.brandLogoBox}>
              {previewLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewLogo} alt={previewName} className={styles.brandLogoImg} />
              ) : (
                previewName.charAt(0).toUpperCase()
              )}
            </span>
            <Stack gap="0-5">
              <strong>{previewName}</strong>
              <span className={styles.metaText}>
                Shown on sign-in pages, emails, and the two-factor issuer.
              </span>
            </Stack>
          </div>
          <span className={styles.brandIconBadge}>
            {previewIcon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewIcon} alt="" className={styles.brandIconImg} />
            ) : null}
            <span>{previewIcon ? "Browser icon set" : "Default browser icon"}</span>
          </span>
        </div>

        {formError ? (
          <Alert variant="danger" title="Could not save branding" description={formError} />
        ) : null}

        <form onSubmit={(e) => void handleSave(e)}>
          <Stack gap="3">
            <Input
              label="Display name"
              placeholder={fallbackName}
              value={displayName}
              disabled={!canManage || updateMutation.isPending}
              error={fieldErrors.displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <Grid columns={{ base: 1, sm: 2 }} gap="3">
              <Input
                label="Logo URL (HTTPS)"
                placeholder="https://cdn.example.com/logo.png"
                value={logoUrl}
                disabled={!canManage || updateMutation.isPending}
                error={fieldErrors.logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
              />
              <Input
                label="Browser icon URL (HTTPS)"
                placeholder="https://cdn.example.com/favicon.png"
                value={iconUrl}
                disabled={!canManage || updateMutation.isPending}
                error={fieldErrors.iconUrl}
                onChange={(e) => setIconUrl(e.target.value)}
              />
            </Grid>
            <Stack direction="horizontal" justify="end" gap="2">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!canManage || updateMutation.isPending}
                loading={updateMutation.isPending}
              >
                Save branding
              </Button>
            </Stack>
          </Stack>
        </form>
      </Stack>
    </Section>
  );
}
