"use client";

import React, { useState } from "react";
import { isApiError, useTenantSettings, useUpdateTenantSettings } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  DescriptionList,
  EmptyState,
  Input,
  PageHeader,
  Section,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { TenantSettingsDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { formatTermCount, useTerms } from "@/lib/terms";
import styles from "./TenantSettingsView.module.css";

interface TenantSettingsFormsProps {
  readonly tenantId: string;
  readonly settings: TenantSettingsDto;
}

function mapFieldErrors(error: unknown): {
  name?: string;
  domain?: string;
  form?: string;
} {
  if (!isApiError(error)) {
    return { form: error instanceof Error ? error.message : "Unable to update settings." };
  }
  const next: { name?: string; domain?: string; form?: string } = {};
  for (const detail of error.details) {
    if (detail.field === "name" && !next.name) next.name = detail.message;
    else if (detail.field === "domain" && !next.domain) next.domain = detail.message;
  }
  if (!next.name && !next.domain) {
    next.form = error.message;
  }
  return next;
}

function TenantSettingsForms({ tenantId, settings }: TenantSettingsFormsProps) {
  const { showToast } = useUiFeedback();
  const t = useTerms();
  const updateSettings = useUpdateTenantSettings(tenantId);

  const [companyName, setCompanyName] = useState(settings.name);
  const [domainInput, setDomainInput] = useState(settings.domain);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    domain?: string;
    form?: string;
  }>({});

  async function handleCompanySubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = companyName.trim();
    if (!clean) return;
    setFieldErrors({});
    try {
      await updateSettings.mutateAsync({ name: clean });
      showToast(`${t.Tenant} name updated successfully`, "success");
    } catch (error) {
      setFieldErrors(mapFieldErrors(error));
    }
  }

  async function handleDomainSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = domainInput.trim();
    if (!clean) return;
    setFieldErrors({});
    try {
      await updateSettings.mutateAsync({ domain: clean });
      showToast("Custom domain updated successfully", "success");
    } catch (error) {
      setFieldErrors(mapFieldErrors(error));
    }
  }

  const planBillingText = `Annual (${formatMoney(settings.plan.annualPriceMinor, settings.plan.currency)}/mo)`;
  const planOfficesText =
    settings.plan.officesLimit >= 999
      ? `Unlimited ${t.Offices}`
      : `Up to ${formatTermCount(settings.plan.officesLimit, "office", { capitalize: true, dictionary: t })}`;

  return (
    <Stack direction="vertical" gap="6">
      <PageHeader
        title="Settings"
        description="Manage organization profile, primary domain routing, and active subscription plan."
      />

      <div className={styles.content}>
        <Stack direction="vertical" gap="6">
          {fieldErrors.form ? (
            <Alert variant="danger" title="Update failed" description={fieldErrors.form} />
          ) : null}

          <Section title={`${t.Tenant} Profile`}>
            <form id="tenant-company-form" onSubmit={(e) => void handleCompanySubmit(e)}>
              <Stack direction="vertical" gap="4">
                <Input
                  id="tenant-name-input"
                  label={`${t.Tenant} Name`}
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  error={fieldErrors.name}
                  required
                />
                <Input
                  id="tenant-owner-name"
                  label="Account Owner"
                  type="text"
                  value={settings.ownerName}
                  readOnly
                  disabled
                />
                <Input
                  id="tenant-owner-email"
                  label="Owner Email"
                  type="email"
                  value={settings.ownerEmail}
                  readOnly
                  disabled
                />
                <div className={styles.actionsRow}>
                  <Button type="submit" variant="primary" loading={updateSettings.isPending}>
                    Save {t.Tenant} Changes
                  </Button>
                </div>
              </Stack>
            </form>
          </Section>

          <Section title="Domain Configuration">
            <form id="tenant-domain-form" onSubmit={(e) => void handleDomainSubmit(e)}>
              <Stack direction="vertical" gap="4">
                <div>
                  <div className={styles.domainRow}>
                    <div className={styles.domainInputWrap}>
                      <Input
                        id="tenant-domain-input"
                        label="Custom Domain"
                        type="text"
                        value={domainInput}
                        onChange={(e) => setDomainInput(e.target.value)}
                        error={fieldErrors.domain}
                        required
                      />
                    </div>
                    <Badge variant="success">SSL Active</Badge>
                  </div>
                  <p className={styles.helperText}>
                    {t.Tenant} landing and workspace traffic will resolve to this domain.
                  </p>
                </div>
                <div className={styles.actionsRow}>
                  <Button type="submit" variant="primary" loading={updateSettings.isPending}>
                    Save Domain Settings
                  </Button>
                </div>
              </Stack>
            </form>
          </Section>

          <Section
            title="Plan Brought"
            description="Subscription license and tier entitlement"
            actions={<Badge variant="success">Active Subscription</Badge>}
          >
            <DescriptionList
              columns={2}
              items={[
                { label: "Plan Name", value: settings.plan.name },
                { label: "Billing Frequency", value: planBillingText },
                { label: "Provisioned On", value: settings.createdAt },
                { label: `${t.Offices} Entitlement`, value: planOfficesText },
              ]}
            />
            <div className={styles.entitlementsWrap}>
              <div className={styles.entitlementsHeading}>Included Entitlements:</div>
              <ul className={styles.entitlementsList}>
                {settings.plan.entitlements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </Section>
        </Stack>
      </div>
    </Stack>
  );
}

export function TenantSettingsView({ tenantId }: { readonly tenantId: string }) {
  const terms = useTerms();
  const { data, isLoading, isError, error, refetch } = useTenantSettings(tenantId);

  if (isLoading) {
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader
          title="Settings"
          description="Manage organization profile, primary domain routing, and active subscription plan."
        />
        <div className={styles.content}>
          <Stack direction="vertical" gap="4">
            <Skeleton height="220px" />
            <Skeleton height="160px" />
            <Skeleton height="200px" />
          </Stack>
        </div>
      </Stack>
    );
  }

  if (isError) {
    const isForbidden = isApiError(error) && error.status === 403;
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader
          title="Settings"
          description="Manage organization profile, primary domain routing, and active subscription plan."
        />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : `Unable to load ${terms.tenant} settings`}
          description={
            isApiError(error)
              ? error.message
              : "An unexpected error occurred while loading settings."
          }
          action={
            isForbidden ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  if (!data) {
    return (
      <EmptyState
        title={`${terms.Tenant} settings unavailable`}
        description="No settings record was found for this organization."
      />
    );
  }

  return (
    <TenantSettingsForms
      key={`${data.id}-${data.name}-${data.domain}-${data.plan.name}`}
      tenantId={tenantId}
      settings={data}
    />
  );
}
