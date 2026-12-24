"use client";

import React from "react";
import Link from "next/link";
import { useCan } from "@/components/providers/AccessProvider";
import { useModuleLabel } from "@/components/providers/TermsProvider";
import { EmptyState, Grid, PageHeader, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import { OfficeShopSummary } from "./OfficeShopSummary";
import { EcommerceDashboardView } from "./ecommerce/EcommerceDashboardView";
import {
  DraftInvoicesTile,
  OpenFilesTile,
  OwedByClientsTile,
  PendingRequisitionsTile,
} from "./OfficeWorkTiles";
import { useSeesEveryRequisition } from "./requisitions/useSeesEveryRequisition";
import styles from "./OfficeDashboardView.module.css";

export interface OfficeDashboardViewProps {
  tenantId: string;
  officeId: string;
  tenantSlug: string;
  officeSlug: string;
}

export function OfficeDashboardView(props: OfficeDashboardViewProps) {
  const { tenantId, officeId, tenantSlug, officeSlug } = props;
  const t = useTerms();
  const scope = { type: "office" as const, tenantId, officeId };
  // `useCan` also checks that the permission's module is on, so each tile needs one check.
  const canReadFiles = useCan("office.ops.file.read", scope).allowed;
  const canReadLedger = useCan("office.finance.ledger.read", scope).allowed;
  const canReadRequisitions = useCan("office.requisition.read", scope).allowed;
  // Someone who sees only their own requests has nothing to decide.
  const decidesRequisitions = useSeesEveryRequisition(scope) && canReadRequisitions;
  const canReadInvoices = useCan("office.invoice.read", scope).allowed;
  const canReadOrders = useCan("office.commerce.order.read", scope).allowed;
  const canReadStock = useCan("office.commerce.stock.read", scope).allowed;

  const hrefTo = (view: string) =>
    routes.office(tenantSlug as TenantSlug, officeSlug as OfficeSlug, view);
  const hasWorkTiles = canReadFiles || canReadLedger || decidesRequisitions || canReadInvoices;
  const hasShopTiles = canReadOrders || canReadStock;
  const tile = { tenantId, officeId };

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title={`${t.Office} Dashboard`}
        description={`What needs attention in this ${t.office}.`}
      />
      {hasWorkTiles ? (
        <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
          {canReadFiles ? <OpenFilesTile {...tile} href={hrefTo("files")} /> : null}
          {canReadLedger ? <OwedByClientsTile {...tile} href={hrefTo("finances")} /> : null}
          {decidesRequisitions ? (
            <PendingRequisitionsTile {...tile} href={hrefTo("requisitions")} />
          ) : null}
          {canReadInvoices ? <DraftInvoicesTile {...tile} href={hrefTo("invoices")} /> : null}
        </Grid>
      ) : null}
      {hasShopTiles ? <OfficeShopSummary {...props} /> : null}
      {canReadOrders && canReadStock ? <EcommerceDashboardView {...props} embedded /> : null}
      {!hasWorkTiles && !hasShopTiles ? <WelcomeLinks scope={scope} hrefTo={hrefTo} /> : null}
    </Stack>
  );
}

/** For someone whose pages have no tile: a way to those pages instead of an empty dashboard. */
function WelcomeLinks({
  scope,
  hrefTo,
}: {
  scope: { type: "office"; tenantId: string; officeId: string };
  hrefTo: (view: string) => string;
}) {
  const pages = [
    {
      view: "clients",
      label: useModuleLabel("clients").nav,
      allowed: useCan("office.client.read", scope).allowed,
    },
    {
      view: "products",
      label: useModuleLabel("products").nav,
      allowed: useCan("office.commerce.product.read", scope).allowed,
    },
    {
      view: "wallets",
      label: useModuleLabel("wallets").nav,
      allowed: useCan("office.wallet.read", scope).allowed,
    },
    {
      view: "expenses",
      label: useModuleLabel("expenses").nav,
      allowed: useCan("office.expense.read", scope).allowed,
    },
    {
      view: "requisitions",
      label: "My Requisitions",
      allowed: useCan("office.requisition.read", scope).allowed,
    },
  ].filter((page) => page.allowed);

  return (
    <>
      <EmptyState
        variant="card"
        icon="overview"
        title="Welcome"
        description={
          pages.length > 0
            ? "Pick a page to start."
            : "Your pages appear in the menu when they are ready."
        }
      />
      {pages.length > 0 ? (
        <nav aria-label="Your pages" className={styles.breakdownGrid}>
          {pages.map((page) => (
            <Link key={page.view} href={hrefTo(page.view)} className={styles.breakdownItem}>
              {page.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </>
  );
}
