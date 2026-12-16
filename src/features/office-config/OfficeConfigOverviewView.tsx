"use client";

import React from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  Grid,
  Input,
  PageHeader,
  QrewIcon,
  Section,
  Select,
  Stack,
  StatusBadge,
} from "@/components/ui";
import {
  CURRENCY_CODES,
  type CurrencyCode,
  type OfficeOperatingModeDto,
} from "@/contracts";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { OfficeConfigPagesDirectory } from "./OfficeConfigPagesDirectory";
import styles from "./OfficeConfigShared.module.css";
import { OfficeConfigAlerts, OfficeConfigQueryBoundary } from "./OfficeConfigStateGuard";
import { useOfficeConfigOverview } from "./useOfficeConfigOverview";
import { useTerms, withArticle } from "@/lib/terms";

interface OfficeConfigOverviewViewProps {
  tenantId: string;
  officeId: string;
  tenantSlug?: string;
  officeSlug?: string;
}

const MODE_OPTIONS = [
  {
    value: "ecommerce",
    label: "E-Commerce (Dashboard, Customers, Products, Inventory, Suppliers, Orders, Staffs)",
  },
  {
    value: "standard",
    label: "Standard Operations (Dashboard, Clients, Files, Financials, Staffs)",
  },
];

const CURRENCY_OPTIONS = CURRENCY_CODES.map((code) => ({
  value: code,
  label: code,
}));

export function OfficeConfigOverviewView({
  officeId,
  tenantSlug,
  officeSlug,
}: OfficeConfigOverviewViewProps) {
  const terms = useTerms();
  const vm = useOfficeConfigOverview(officeId);

  const guardNode = OfficeConfigQueryBoundary({
    title: `${terms.Office} Configuration Overview`,
    description: "Edit workspace mode, currency, and facility metadata.",
    isLoading: vm.workspaceQuery.isLoading,
    isError: vm.workspaceQuery.isError,
    error: vm.workspaceQuery.error,
    hasData: Boolean(vm.serverData && vm.draftWsConfig && vm.draftFacility),
    variant: "overview",
    notFoundTitle: `${terms.Office} Not Found`,
    notFoundDescription: `Select ${withArticle(terms.office)} from the sidebar switcher to configure its workspace.`,
    onRetry: () => void vm.workspaceQuery.refetch(),
  });
  if (guardNode || !vm.serverData || !vm.draftWsConfig || !vm.draftFacility) return guardNode;

  const { serverData, draftWsConfig, draftFacility } = vm;
  const resolvedTenantSlug = tenantSlug || serverData.tenant.slug;
  const resolvedOfficeSlug = officeSlug || serverData.office.slug;

  return (
    <Stack direction="vertical" gap="5">
      <PageHeader
        title={`${terms.Office} Configuration Overview`}
        description={
          <>
            Edit workspace mode, currency, and facility metadata, save a draft, or{" "}
            <strong>Publish Changes</strong> so {terms.Office} screens reflect them.
          </>
        }
        badge={
          <div className={styles.pageMetaRow}>
            <Badge variant="accent">{serverData.tenant.name}</Badge>
            <span className={styles.mutedSep}>/</span>
            <span className={styles.branchName}>{serverData.office.name}</span>
            <StatusBadge status={serverData.office.status} />
            {vm.hasLocalChanges ? (
              <Badge variant="warning">Unsaved</Badge>
            ) : vm.hasServerDraft ? (
              <Badge variant="info">Draft</Badge>
            ) : (
              <Badge variant="success">Published</Badge>
            )}
          </div>
        }
        actions={
          <Stack direction="horizontal" gap="2" wrap>
            <Button
              variant="secondary"
              disabled={vm.isBusy}
              leftIcon={<QrewIcon name="refresh" />}
              onClick={vm.handleResetAll}
            >
              Reset Defaults
            </Button>
            {vm.hasLocalChanges || vm.hasServerDraft ? (
              <Button
                variant="secondary"
                disabled={vm.isBusy}
                onClick={() => void vm.handleDiscard()}
              >
                Discard
              </Button>
            ) : null}
            <Button
              variant="secondary"
              disabled={!vm.hasLocalChanges || vm.isBusy}
              loading={vm.saveDraftMutation.isPending}
              onClick={() => void vm.handleSaveDraft()}
            >
              Save Draft
            </Button>
            <Button
              variant="primary"
              disabled={(!vm.hasLocalChanges && !vm.hasServerDraft) || vm.isBusy}
              loading={vm.publishMutation.isPending}
              leftIcon={<QrewIcon name="check" />}
              onClick={vm.handlePublishClick}
            >
              Publish Changes
            </Button>
            <Link
              href={routes.office(
                resolvedTenantSlug as TenantSlug,
                resolvedOfficeSlug as OfficeSlug
              )}
              className="qrew-ui-btn qrew-ui-btn--secondary qrew-ui-btn--md"
            >
              Open {terms.Office} Section <QrewIcon name="arrowRight" />
            </Link>
          </Stack>
        }
      />

      <OfficeConfigAlerts
        conflictBanner={vm.conflictBanner}
        versionDrift={vm.versionDrift}
        serverVersion={serverData.version}
        formError={vm.formError}
        onReloadLatest={() => {
          vm.clearFeedback();
          void vm.workspaceQuery.refetch();
        }}
        onDismissError={() => vm.setFormError(null)}
      />

      <Grid columns={{ base: 1, md: 2 }} gap="4">
        <Section
          variant="surface"
          headingLevel="h2"
          title="Workspace Mode & Currency"
          description={`Published changes update the ${terms.Office} sidebar and currency formatting.`}
        >
          <Stack direction="vertical" gap="4">
            <Select
              id="oc-office-mode"
              label={`${terms.Office} Operating Mode`}
              value={draftWsConfig.mode}
              options={MODE_OPTIONS}
              error={vm.fieldErrors.mode}
              onChange={(e) =>
                vm.patchWs((prev) => ({
                  ...prev,
                  mode: e.target.value as OfficeOperatingModeDto,
                }))
              }
            />
            <Select
              id="oc-currency-code"
              label={`${terms.Office} Currency (ISO 4217)`}
              hint={`Locked once money records exist for this ${terms.office}.`}
              value={draftWsConfig.currencyCode}
              options={CURRENCY_OPTIONS}
              error={vm.fieldErrors.currencyCode}
              onChange={(e) =>
                vm.patchWs((prev) => ({
                  ...prev,
                  currencyCode: e.target.value as CurrencyCode,
                }))
              }
            />
          </Stack>
        </Section>

        <Section
          variant="surface"
          headingLevel="h2"
          title="Facility Specifications"
          description={`Metadata persisted in ${terms.office} configuration.`}
        >
          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              id="oc-fac-code"
              label="Facility Code"
              value={draftFacility.code}
              error={vm.fieldErrors["facility.code"]}
              onChange={(e) => vm.patchFacility((prev) => ({ ...prev, code: e.target.value }))}
            />
            <Input
              id="oc-fac-tier"
              label="Tier"
              value={draftFacility.tier}
              error={vm.fieldErrors["facility.tier"]}
              onChange={(e) => vm.patchFacility((prev) => ({ ...prev, tier: e.target.value }))}
            />
            <Input
              id="oc-fac-hours"
              label="Operating Hours"
              value={draftFacility.operatingHours}
              error={vm.fieldErrors["facility.operatingHours"]}
              onChange={(e) =>
                vm.patchFacility((prev) => ({ ...prev, operatingHours: e.target.value }))
              }
            />
            <Input
              id="oc-fac-contact"
              label="Primary Contact"
              value={draftFacility.primaryContact}
              error={vm.fieldErrors["facility.primaryContact"]}
              onChange={(e) =>
                vm.patchFacility((prev) => ({ ...prev, primaryContact: e.target.value }))
              }
            />
          </Grid>
        </Section>
      </Grid>

      <OfficeConfigPagesDirectory
        officeName={serverData.office.name}
        tenantSlug={resolvedTenantSlug}
        officeSlug={resolvedOfficeSlug}
        wsConfig={draftWsConfig}
        onTogglePageVisibility={(pageId, enabled) =>
          vm.patchWs((prev) => ({
            ...prev,
            pages: { ...prev.pages, [pageId]: { ...prev.pages[pageId], enabled } },
          }))
        }
      />
    </Stack>
  );
}
