"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { SetupScopeProvider, useTenantOffices, useTenants } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { Alert, EmptyState, PageHeader, Skeleton, Stack } from "@/components/ui";
import { MODULE_LABEL_DEFAULTS, OfficeModuleKeySchema } from "@/contracts";
import { InvoiceTemplatesView } from "@/features/office-admin";
import { OfficeModuleConfigView } from "@/features/office-config";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformOfficeModuleConfigViewProps {
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly moduleKey: string;
}

export function PlatformOfficeModuleConfigView({
  tenantSlug,
  officeSlug,
  moduleKey,
}: PlatformOfficeModuleConfigViewProps) {
  const t = useTerms();
  const canRead = useCan("platform.office.module.read", { type: "platform" }).allowed;

  const parsedModule = OfficeModuleKeySchema.safeParse(moduleKey);
  const tenantsQuery = useTenants();
  const tenant = useMemo(
    () => (tenantsQuery.data?.items ?? []).find((item) => item.slug === tenantSlug),
    [tenantsQuery.data, tenantSlug]
  );

  const tenantIds = useMemo(() => (tenant ? [tenant.id] : []), [tenant]);
  const officesByTenant = useTenantOffices(tenantIds);
  const officesQuery = tenant ? officesByTenant[tenant.id] : undefined;
  const office = useMemo(
    () => (officesQuery?.data?.items ?? []).find((item) => item.slug === officeSlug),
    [officesQuery?.data, officeSlug]
  );

  const moduleTitle = parsedModule.success
    ? (MODULE_LABEL_DEFAULTS[parsedModule.data] as Readonly<Record<string, string>>).nav
    : moduleKey;

  const breadcrumbs = (
    <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
      <Link href={routes.platform("tenants")} className={styles.breadcrumbLink}>
        {`All ${t.Tenants}`}
      </Link>
      <span aria-hidden="true">/</span>
      <Link
        href={routes.platformTenantConfig(tenantSlug as TenantSlug)}
        className={styles.breadcrumbLink}
      >
        {tenant ? tenant.name : tenantSlug}
      </Link>
      <span aria-hidden="true">/</span>
      <Link
        href={routes.platformOfficeConfig(tenantSlug as TenantSlug, officeSlug as OfficeSlug)}
        className={styles.breadcrumbLink}
      >
        {office ? `${office.name} Config` : `${t.Office} Config`}
      </Link>
      <span aria-hidden="true">/</span>
      <span>{moduleTitle}</span>
    </nav>
  );

  if (!canRead) {
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        <PageHeader title={`${moduleTitle} Configuration`} />
        <Alert
          variant="danger"
          title="Access denied"
          description={`You do not have permission to view module configuration for this ${t.office}.`}
        />
      </Stack>
    );
  }

  if (!parsedModule.success) {
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        <EmptyState
          variant="card"
          icon="layers"
          title="Module not found"
          description={`Unknown module "${moduleKey}".`}
        />
      </Stack>
    );
  }

  if (tenantsQuery.isLoading || (Boolean(tenant) && officesQuery?.isPending)) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        {breadcrumbs}
        <Skeleton height="64px" />
        <Skeleton height="220px" />
      </Stack>
    );
  }

  if (!tenant || !office) {
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        <EmptyState
          variant="card"
          icon="building2"
          title={`${t.Office} not found`}
          description={`No ${t.office} matched "${officeSlug}" under "${tenantSlug}".`}
        />
      </Stack>
    );
  }

  return (
    <SetupScopeProvider value="platform">
      <OfficeModuleConfigView
        key={`${tenant.id}_${office.id}_${parsedModule.data}`}
        tenantId={tenant.id}
        officeId={office.id}
        moduleKey={parsedModule.data}
        context="platform"
        headerPrefix={breadcrumbs}
        setupTab={
          parsedModule.data === "invoice_templates"
            ? {
                label: "Templates",
                content: (
                  <Stack gap="4">
                    <Alert
                      variant="info"
                      title="Preview amounts are in USD"
                      description={`Invoices of this ${t.office} use its own currency.`}
                    />
                    <InvoiceTemplatesView tenantId={tenant.id} officeId={office.id} />
                  </Stack>
                ),
              }
            : undefined
        }
      />
    </SetupScopeProvider>
  );
}
