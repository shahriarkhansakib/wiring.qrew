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
  Switch,
} from "@/components/ui";
import type { OfficeConfigurablePageId } from "@/contracts";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import styles from "./OfficeConfigShared.module.css";
import { OfficeConfigAlerts, OfficeConfigQueryBoundary } from "./OfficeConfigStateGuard";
import { OfficeSectionFieldsEditor } from "./OfficeSectionFieldsEditor";
import { OfficeSectionListsEditor } from "./OfficeSectionListsEditor";
import { OfficeSectionWidgetsActions } from "./OfficeSectionWidgetsActions";
import { OFFICE_TARGET_VIEW } from "./office-section-config-meta";
import { useOfficeSectionConfig } from "./useOfficeSectionConfig";
import { useTerms } from "@/lib/terms";

interface OfficeSectionConfigViewProps {
  officeId: string;
  pageId: OfficeConfigurablePageId;
  tenantSlug?: string;
  officeSlug?: string;
}

const LAYOUT_OPTIONS = [
  { value: "list", label: "List (Table)" },
  { value: "grid", label: "Grid (Cards)" },
];

const RANGE_OPTIONS = [
  { value: "7", label: "Last 7 Days" },
  { value: "30", label: "Last 30 Days" },
  { value: "90", label: "Last 90 Days" },
];

export function OfficeSectionConfigView({
  officeId,
  pageId,
  tenantSlug,
  officeSlug,
}: OfficeSectionConfigViewProps) {
  const terms = useTerms();
  const vm = useOfficeSectionConfig(officeId, pageId);

  const guardNode = OfficeConfigQueryBoundary({
    title: "Section Configuration",
    description: "Configure section titles, fields, actions, and options.",
    isLoading: vm.workspaceQuery.isLoading,
    isError: vm.workspaceQuery.isError,
    error: vm.workspaceQuery.error,
    hasData: Boolean(vm.serverData && vm.draftPage && vm.publishedPage),
    variant: "section",
    onRetry: () => void vm.workspaceQuery.refetch(),
  });
  if (guardNode || !vm.serverData || !vm.draftPage || !vm.publishedPage) return guardNode;

  const { serverData, draftPage, publishedPage } = vm;
  const resolvedTenantSlug = tenantSlug || serverData.tenant.slug;
  const resolvedOfficeSlug = officeSlug || serverData.office.slug;

  return (
    <Stack direction="vertical" gap="5">
      <PageHeader
        breadcrumbs={[
          {
            label: `${terms.Office} Config`,
            href: routes.officeConfig(
              resolvedTenantSlug as TenantSlug,
              resolvedOfficeSlug as OfficeSlug,
              "overview"
            ),
          },
          { label: `${draftPage.sidebarLabel} Config` },
        ]}
        title={`${draftPage.sidebarLabel} Config`}
        description={
          <>
            Edit settings below, save a draft, or <strong>Publish Changes</strong> to apply them to{" "}
            <strong>{draftPage.title}</strong> in <strong>{serverData.office.name}</strong>.
          </>
        }
        badge={
          vm.hasLocalChanges ? (
            <Badge variant="warning">Unsaved</Badge>
          ) : vm.hasServerDraft ? (
            <Badge variant="info">Draft</Badge>
          ) : (
            <Badge variant="success">Published</Badge>
          )
        }
        actions={
          <Stack direction="horizontal" gap="2" wrap>
            <Button
              variant="secondary"
              disabled={vm.isBusy}
              leftIcon={<QrewIcon name="refresh" />}
              onClick={vm.handleResetPage}
            >
              Reset Page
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
            <Button variant="secondary" disabled={vm.isBusy} onClick={vm.handleOpenPreview}>
              Preview
            </Button>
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
                resolvedOfficeSlug as OfficeSlug,
                OFFICE_TARGET_VIEW[pageId]
              )}
              className="qrew-ui-btn qrew-ui-btn--secondary qrew-ui-btn--md"
            >
              Open {publishedPage.sidebarLabel} in {terms.Office} <QrewIcon name="arrowRight" />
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

      <Section
        variant="surface"
        headingLevel="h2"
        title="Page Title, Labels & Visibility"
        description={`Rename how this page appears in the ${terms.Office} sidebar, page heading, buttons, and empty states.`}
        actions={
          <div className={styles.switchBox}>
            <Switch
              checked={draftPage.enabled}
              label={draftPage.enabled ? `Enabled in ${terms.Office}` : `Hidden in ${terms.Office}`}
              ariaLabel={`Enable ${draftPage.sidebarLabel} in ${terms.Office}`}
              onCheckedChange={(enabled) => vm.updatePage({ enabled })}
            />
          </div>
        }
      >
        <Stack direction="vertical" gap="4">
          <Grid columns={{ base: 1, md: 3 }} gap="3">
            <Input
              id="oc-sidebar-label"
              label="Sidebar Link Label"
              value={draftPage.sidebarLabel}
              placeholder="e.g. Clients"
              error={vm.fieldErrors["page.sidebarLabel"]}
              onChange={(e) => vm.updatePage({ sidebarLabel: e.target.value })}
            />
            <Input
              id="oc-page-title"
              label={`${terms.Office} Page Title (H1)`}
              value={draftPage.title}
              placeholder="e.g. Clients"
              error={vm.fieldErrors["page.title"]}
              onChange={(e) => vm.updatePage({ title: e.target.value })}
            />
            <Input
              id="oc-page-desc"
              label="Page Subtitle / Description"
              value={draftPage.description}
              error={vm.fieldErrors["page.description"]}
              onChange={(e) => vm.updatePage({ description: e.target.value })}
            />
          </Grid>

          {pageId !== "dashboard" ? (
            <Grid columns={{ base: 1, md: 3 }} gap="3">
              <Input
                id="oc-singular-name"
                label="Singular Entity Label"
                value={draftPage.singularName}
                placeholder="e.g. Client"
                error={vm.fieldErrors["page.singularName"]}
                onChange={(e) => vm.updatePage({ singularName: e.target.value })}
              />
              <Input
                id="oc-plural-name"
                label="Plural Entity Label"
                value={draftPage.pluralName}
                placeholder="e.g. Clients"
                error={vm.fieldErrors["page.pluralName"]}
                onChange={(e) => vm.updatePage({ pluralName: e.target.value })}
              />
              {pageId === "products" || pageId === "inventory" ? (
                <Select
                  id="oc-default-layout"
                  label="Default View Layout"
                  value={draftPage.defaultLayout || "list"}
                  options={LAYOUT_OPTIONS}
                  onChange={(e) =>
                    vm.updatePage({ defaultLayout: e.target.value as "list" | "grid" })
                  }
                />
              ) : null}
            </Grid>
          ) : (
            <Grid columns={{ base: 1, md: 3 }} gap="3">
              <Select
                id="oc-dashboard-range"
                label="Default Sales Chart Range"
                value={String(draftPage.defaultRangeDays || 30)}
                options={RANGE_OPTIONS}
                onChange={(e) =>
                  vm.updatePage({ defaultRangeDays: Number(e.target.value) as 7 | 30 | 90 })
                }
              />
            </Grid>
          )}

          {pageId === "products" ? (
            <Grid columns={{ base: 1, md: 3 }} gap="3">
              <Input
                id="oc-products-pagesize"
                label="Products Per Page"
                type="number"
                min={2}
                max={100}
                value={String(draftPage.pageSize || 10)}
                error={vm.fieldErrors["page.pageSize"]}
                onChange={(e) =>
                  vm.updatePage({ pageSize: Math.max(2, Number(e.target.value) || 10) })
                }
              />
            </Grid>
          ) : null}
        </Stack>
      </Section>

      <OfficeSectionWidgetsActions page={draftPage} updatePage={vm.updatePage} />

      {pageId !== "dashboard" ? (
        <OfficeSectionFieldsEditor
          page={draftPage}
          renamedFields={vm.renamedFields}
          updatePage={vm.updatePage}
          onDiscardRenames={vm.handleDiscardFieldRenames}
        />
      ) : null}

      <OfficeSectionListsEditor page={draftPage} updatePage={vm.updatePage} />
    </Stack>
  );
}
