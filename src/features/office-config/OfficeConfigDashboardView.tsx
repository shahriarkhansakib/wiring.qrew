"use client";

import React from "react";
import Link from "next/link";
import {
  API_MODE,
  isApiError,
  useCommerceFieldDefinitions,
  useOfficeConfigWorkspace,
  useInvoiceTemplates,
  useOfficeModules,
  useOfficeRoles,
} from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Grid,
  PageHeader,
  QrewIcon,
  Skeleton,
  Stack,
} from "@/components/ui";
import { evaluateRoutePolicy, getRoutePolicy } from "@/lib/route-policies";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import styles from "./OfficeConfigDashboardView.module.css";

interface ConfigStatusTile {
  id: string;
  title: string;
  done: boolean;
  detail: string;
  href: string;
  actionLabel: string;
}

export function OfficeConfigDashboardView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
}: {
  tenantId: string;
  officeId: string;
  tenantSlug: string;
  officeSlug: string;
}) {
  const t = useTerms();
  const isMock = API_MODE !== "http";
  const { can, snapshot } = useAccess();
  const scope = { type: "office" as const, tenantId, officeId };

  const canReadSettings =
    can("office.settings.read", scope).allowed ||
    can("office.settings.manage", scope).allowed ||
    can("platform.office.manage", scope).allowed;
  const canReadFields =
    can("office.custom_field.read", scope).allowed ||
    can("platform.office.manage", scope).allowed;
  const canReadTemplates =
    can("office.invoice_template.read", scope).allowed &&
    evaluateRoutePolicy(getRoutePolicy("office-config", "invoice-templates"), snapshot, {
      tenantId,
      officeId,
    }).allowed;

  const modulesQuery = useOfficeModules(
    canReadSettings ? tenantId : "",
    canReadSettings ? officeId : ""
  );
  const fieldsQuery = useCommerceFieldDefinitions(
    canReadFields ? tenantId : "",
    canReadFields ? officeId : ""
  );
  const rolesQuery = useOfficeRoles(
    canReadSettings ? tenantId : "",
    canReadSettings ? officeId : ""
  );
  const templatesQuery = useInvoiceTemplates(
    canReadTemplates ? tenantId : "",
    canReadTemplates ? officeId : ""
  );
  const workspaceQuery = useOfficeConfigWorkspace(isMock && canReadSettings ? officeId : "");

  const isLoading =
    (canReadSettings && (modulesQuery.isPending || rolesQuery.isPending)) ||
    (canReadFields && fieldsQuery.isPending) ||
    (canReadTemplates && templatesQuery.isPending) ||
    (isMock && canReadSettings && workspaceQuery.isPending);

  const bTenant = tenantSlug as TenantSlug;
  const bOffice = officeSlug as OfficeSlug;

  if (!canReadSettings && !canReadFields && !(canReadTemplates)) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title={`${t.Office} Configuration`}
          description={`Set-up status for this ${t.office}.`}
        />
        <EmptyState
          variant="card"
          icon="shield"
          title="No configuration tiles available"
          description={`Your role does not include configuration permissions for this ${t.office}.`}
        />
      </Stack>
    );
  }

  if (isLoading) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading {t.office} configuration status…</span>
        <PageHeader
          title={`${t.Office} Configuration`}
          description={`Set-up status for this ${t.office}.`}
        />
        <Grid columns={{ base: 1, sm: 2, lg: 3 }} gap="4">
          {[0, 1, 2].map((idx) => (
            <Skeleton key={idx} height="132px" />
          ))}
        </Grid>
      </Stack>
    );
  }

  const firstError =
    (canReadSettings ? modulesQuery.error ?? rolesQuery.error : null) ??
    (canReadFields ? fieldsQuery.error : null) ??
    (canReadTemplates ? templatesQuery.error : null) ??
    (isMock && canReadSettings ? workspaceQuery.error : null);

  if (firstError) {
    const isForbidden = isApiError(firstError) && firstError.isForbidden;
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title={`${t.Office} Configuration`}
          description={`Set-up status for this ${t.office}.`}
        />
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access denied" : "Unable to load configuration status"}
          description={isApiError(firstError) ? firstError.message : "Could not load set-up status."}
          action={
            isForbidden ? undefined : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (canReadSettings) {
                    void modulesQuery.refetch();
                    void rolesQuery.refetch();
                  }
                  if (canReadFields) void fieldsQuery.refetch();
                  if (canReadTemplates) void templatesQuery.refetch();
                  if (isMock && canReadSettings) void workspaceQuery.refetch();
                }}
              >
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  const tiles: ConfigStatusTile[] = [];

  if (canReadSettings && modulesQuery.data) {
    const canOpenModules =
      modulesQuery.data.allowModuleToggle &&
      evaluateRoutePolicy(getRoutePolicy("office-config", "modules"), snapshot, {
        tenantId,
        officeId,
      }).allowed;
    if (canOpenModules) {
      const enabledCount = modulesQuery.data.modules.filter((m) => m.enabled).length;
      tiles.push({
        id: "modules",
        title: "Modules",
        done: enabledCount > 0,
        detail:
          enabledCount > 0
            ? `${enabledCount} module${enabledCount === 1 ? "" : "s"} enabled.`
            : "No optional modules enabled yet.",
        href: routes.officeConfig(bTenant, bOffice, "modules"),
        actionLabel: "Configure modules",
      });
    }
  }

  if (
    false &&
    canReadFields &&
    fieldsQuery.data &&
    evaluateRoutePolicy(getRoutePolicy("office-config", "fields"), snapshot, {
      tenantId,
      officeId,
    }).allowed
  ) {
    const activeFields = (fieldsQuery.data ?? []).filter((f) => !f.retiredAt).length;
    tiles.push({
      id: "fields",
      title: "Custom Fields",
      done: activeFields > 0,
      detail:
        activeFields > 0
          ? `${activeFields} active custom field${activeFields === 1 ? "" : "s"}.`
          : "No active custom fields defined yet.",
      href: routes.officeConfig(bTenant, bOffice, "fields"),
      actionLabel: "Manage custom fields",
    });
  }

  if (
    canReadSettings &&
    rolesQuery.data &&
    evaluateRoutePolicy(getRoutePolicy("office-config", "roles"), snapshot, {
      tenantId,
      officeId,
    }).allowed
  ) {
    const roleCount = rolesQuery.data.length;
    tiles.push({
      id: "roles",
      title: "Roles & Permissions",
      done: roleCount > 0,
      detail:
        roleCount > 0
          ? `${roleCount} role${roleCount === 1 ? "" : "s"} configured.`
          : "No roles configured yet.",
      href: routes.officeConfig(bTenant, bOffice, "roles"),
      actionLabel: "Manage roles",
    });
  }

  if (
    canReadTemplates &&
    templatesQuery.data &&
    evaluateRoutePolicy(getRoutePolicy("office-config", "invoice-templates"), snapshot, {
      tenantId,
      officeId,
    }).allowed
  ) {
    const templateCount = templatesQuery.data.items.filter((tpl) => tpl.status === "active").length;
    tiles.push({
      id: "invoice-templates",
      title: "Invoice Templates",
      done: templateCount > 0,
      detail:
        templateCount > 0
          ? `${templateCount} active invoice template${templateCount === 1 ? "" : "s"}.`
          : "No active invoice templates configured.",
      href: routes.officeConfig(bTenant, bOffice, "invoice-templates"),
      actionLabel: "Manage templates",
    });
  }

  if (
    isMock &&
    canReadSettings &&
    workspaceQuery.data &&
    evaluateRoutePolicy(getRoutePolicy("office-config", "dashboard-config"), snapshot, {
      tenantId,
      officeId,
    }).allowed
  ) {
    const hasDraft = Boolean(workspaceQuery.data.draft);
    tiles.push({
      id: "workspace-labels",
      title: "Workspace & Labels",
      done: !hasDraft,
      detail: hasDraft ? "Unpublished draft changes pending." : "Published configuration is live.",
      href: routes.officeConfig(bTenant, bOffice, "dashboard-config"),
      actionLabel: "Edit workspace labels",
    });
  }

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title={`${t.Office} Configuration`}
        description={`Set-up status for this ${t.office}.`}
      />

      {tiles.length === 0 ? (
        <EmptyState
          variant="card"
          icon="settings"
          title="No configuration tiles available"
          description="No configuration items are available for your current permissions."
        />
      ) : (
        <Grid columns={{ base: 1, sm: 2, lg: 3 }} gap="4">
          {tiles.map((tile) => (
            <Card key={tile.id} className={styles.tileCard}>
              <CardContent className={styles.tileBody}>
                <Stack gap="3" className={styles.tileInner}>
                  <div className={styles.tileHeader}>
                    <strong className={styles.tileTitle}>{tile.title}</strong>
                    <Badge variant={tile.done ? "success" : "warning"}>
                      {tile.done ? "Done" : "Not set"}
                    </Badge>
                  </div>
                  <p className={styles.tileDesc}>{tile.detail}</p>
                  <div className={styles.tileFooter}>
                    <Link href={tile.href} className={styles.tileLink}>
                      <span>{tile.actionLabel}</span>
                      <QrewIcon name="arrowRight" size={14} />
                    </Link>
                  </div>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Grid>
      )}
    </Stack>
  );
}
