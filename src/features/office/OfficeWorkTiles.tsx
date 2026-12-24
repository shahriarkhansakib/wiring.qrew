"use client";

import React from "react";
import Link from "next/link";
import {
  isApiError,
  useCommerceOfficeSettings,
  useFinanceSummary,
  useInvoices,
  useOfficeRequisitions,
  useQrewOfficeFiles,
} from "@/api";
import { useModuleLabel } from "@/components/providers/TermsProvider";
import { Alert, Button, QrewIcon, Skeleton, StatCard } from "@/components/ui";
import { formatAmountInOfficeCurrency } from "./finances/finances-helpers";
import styles from "./OfficeDashboardView.module.css";

/**
 * One component per tile, each with its own query: a tile that is not rendered sends no request,
 * and one that fails does not take the others down. The dashboard checks permission and module.
 */
interface WorkTileProps {
  tenantId: string;
  officeId: string;
  href: string;
}

interface TileQuery {
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => unknown;
}

function WorkTile({
  query,
  href,
  label,
  value,
  hint,
  icon,
}: {
  query: TileQuery;
  href: string;
  label: string;
  value: string | number | undefined;
  hint: string;
  icon: React.ComponentProps<typeof QrewIcon>["name"];
}) {
  if (query.isPending) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">Loading {label}…</span>
        <Skeleton height="104px" />
      </div>
    );
  }
  if (query.isError || value === undefined) {
    // The server is stricter than the access snapshot: nothing to show, and nothing to retry.
    if (isApiError(query.error) && query.error.isForbidden) return null;
    return (
      <Alert
        variant="danger"
        title={`Could not load ${label}`}
        description={isApiError(query.error) ? query.error.message : "Check your connection."}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void query.refetch()}
            loading={query.isFetching}
          >
            Retry
          </Button>
        }
      />
    );
  }
  return (
    <Link href={href} className={styles.tileLink}>
      <StatCard label={label} value={value} hint={hint} icon={<QrewIcon name={icon} size={16} />} />
    </Link>
  );
}

export function OpenFilesTile({ tenantId, officeId, href }: WorkTileProps) {
  const files = useModuleLabel("ops_files");
  const query = useQrewOfficeFiles(tenantId, officeId, { lifecycle: "open", page: 1, pageSize: 1 });
  return (
    <WorkTile
      query={query}
      href={href}
      label={`Open ${files.plural}`}
      value={query.data?.meta.totalItems}
      hint="Not completed yet"
      icon="file"
    />
  );
}

export function OwedByClientsTile({ tenantId, officeId, href }: WorkTileProps) {
  const clients = useModuleLabel("clients");
  const settings = useCommerceOfficeSettings(tenantId, officeId);
  const summary = useFinanceSummary(tenantId, officeId);
  // An amount without its currency would be a guess, so the tile waits for both.
  const query = settings.isPending || settings.isError ? settings : summary;
  const currency = settings.data?.currency;
  return (
    <WorkTile
      query={query}
      href={href}
      label={`Owed by ${clients.plural}`}
      value={
        summary.data && settings.data
          ? formatAmountInOfficeCurrency(summary.data.totalOwedMinor, currency)
          : undefined
      }
      hint={currency ? `Balances in ${currency}` : "No currency set yet"}
      icon="dollar"
    />
  );
}

export function PendingRequisitionsTile({ tenantId, officeId, href }: WorkTileProps) {
  const query = useOfficeRequisitions(tenantId, officeId, {
    status: "pending",
    page: 1,
    pageSize: 1,
  });
  return (
    <WorkTile
      query={query}
      href={href}
      label="Requisitions waiting"
      value={query.data?.meta.totalItems}
      hint="Need a decision"
      icon="list"
    />
  );
}

export function DraftInvoicesTile({ tenantId, officeId, href }: WorkTileProps) {
  const invoices = useModuleLabel("invoices");
  const query = useInvoices(tenantId, officeId, { status: "draft", page: 1, pageSize: 1 });
  return (
    <WorkTile
      query={query}
      href={href}
      label={`Draft ${invoices.plural}`}
      value={query.data?.meta.totalItems}
      hint="Not issued yet"
      icon="file"
    />
  );
}
