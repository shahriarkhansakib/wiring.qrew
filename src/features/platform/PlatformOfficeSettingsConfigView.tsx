"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  isApiError,
  usePlatformOfficeCurrency,
  useTenantOffices,
  useTenants,
  useUpdatePlatformOfficeCurrency,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Section,
  Skeleton,
  Stack,
} from "@/components/ui";
import { CURRENCY_CODES, CURRENCY_MINOR_UNITS } from "@/contracts";
import { currencyExponent, currencyName, formatMoney } from "@/lib/money";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import styles from "./PlatformOfficeSettingsConfigView.module.css";

interface PlatformOfficeSettingsConfigViewProps {
  readonly tenantSlug: string;
  readonly officeSlug: string;
}

export function formatCurrencyRelabelExample(fromCurrency: string, toCurrency: string): string {
  const fromMinor = 1000 * 10 ** currencyExponent(fromCurrency);
  const toMinor = 1000 * 10 ** currencyExponent(toCurrency);
  return `${formatMoney(fromMinor, fromCurrency)} becomes ${formatMoney(toMinor, toCurrency)}`;
}

export function PlatformOfficeSettingsConfigView({
  tenantSlug,
  officeSlug,
}: PlatformOfficeSettingsConfigViewProps) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const [search, setSearch] = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const canRead = useCan("platform.office.module.read", { type: "platform" }).allowed;
  const canUpdate = useCan("platform.office.module.update", { type: "platform" }).allowed;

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

  const currencyQuery = usePlatformOfficeCurrency(tenant?.id ?? "", office?.id ?? "", {
    enabled: canRead && Boolean(tenant?.id) && Boolean(office?.id),
  });
  const updateMutation = useUpdatePlatformOfficeCurrency(tenant?.id ?? "", office?.id ?? "");

  const currencyRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return CURRENCY_CODES.map((code) => ({
      code,
      name: currencyName(code),
      minorUnits: CURRENCY_MINOR_UNITS[code] ?? 2,
    })).filter(
      (item) =>
        !query ||
        item.code.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query)
    );
  }, [search]);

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
      <span>Settings</span>
    </nav>
  );

  const header = (
    <PageHeader
      title={office ? `${office.name} — Settings` : "Settings"}
      description={`Configure the operating currency for this ${t.office}.`}
    />
  );

  if (!canRead) {
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <Alert
          variant="danger"
          title="Access denied"
          description={`You do not have permission to view settings for this ${t.office}.`}
        />
      </Stack>
    );
  }

  if (
    tenantsQuery.isLoading ||
    (Boolean(tenant) && officesQuery?.isPending) ||
    (Boolean(tenant) && Boolean(office) && currencyQuery.isLoading)
  ) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        {breadcrumbs}
        {header}
        <Skeleton height="84px" />
        <Skeleton height="280px" />
      </Stack>
    );
  }

  if (tenantsQuery.isError) {
    const err = tenantsQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access denied" : `Unable to load ${t.tenant}`}
          description={isApiError(err) ? err.message : `Could not load ${t.tenant} details.`}
          action={
            isForbidden ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void tenantsQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  if (!tenant || !office) {
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <EmptyState
          variant="card"
          icon="building2"
          title={`${t.Office} not found`}
          description={`No ${t.office} matched "${officeSlug}" under "${tenantSlug}".`}
        />
      </Stack>
    );
  }

  if (currencyQuery.isError || !currencyQuery.data) {
    const err = currencyQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Settings unavailable" : `Unable to load ${t.office} currency`}
          description={
            isApiError(err)
              ? err.message
              : `An unexpected error occurred while loading ${t.office} currency.`
          }
          action={
            isForbidden ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void currencyQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  const currentCurrency = currencyQuery.data.currency;
  const currentMinorUnits = currencyQuery.data.minorUnits;
  const pendingCurrency = selectedCurrency && selectedCurrency !== currentCurrency ? selectedCurrency : null;

  async function handleConfirmSave() {
    if (!pendingCurrency || !canUpdate || updateMutation.isPending) return;
    setSaveError(null);
    try {
      await updateMutation.mutateAsync({ currency: pendingCurrency });
      setConfirmOpen(false);
      setSelectedCurrency(null);
      showToast(`${t.Office} currency updated to ${pendingCurrency}.`, "success");
    } catch (err) {
      const msg = isApiError(err)
        ? err.message
        : `Failed to update ${t.office} currency.`;
      setSaveError(msg);
      setConfirmOpen(false);
      showToast(msg, "danger");
    }
  }

  return (
    <Stack gap="5" className={styles.page}>
      {breadcrumbs}
      {header}

      {!canUpdate ? (
        <Alert
          variant="info"
          title="Read-only access"
          description={`You can view currency settings for this ${t.office}, but you do not have permission to change them.`}
        />
      ) : null}

      {saveError ? (
        <Alert variant="danger" title="Currency change refused" description={saveError} />
      ) : null}

      <Section title="Current Currency">
        <div className={styles.currentRow} data-testid="current-office-currency">
          <div className={styles.currentMeta}>
            <Badge variant="mono">{currentCurrency}</Badge>
            <span className={styles.currentName}>{currencyName(currentCurrency)}</span>
            <Badge variant="neutral">{`${currentMinorUnits} decimal places`}</Badge>
          </div>
          <p className={styles.mutedText}>
            {`New ${t.offices} start with BDT. Changing currency relabels existing amounts without converting them.`}
          </p>
        </div>
      </Section>

      <Section title="Change Currency">
        <Stack gap="4">
          <div className={styles.listToolbar}>
            <div className={styles.searchField}>
              <Input
                label="Search currencies"
                placeholder="Search by ISO code or currency name (e.g. USD, Taka, JPY)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="currency-search-input"
              />
            </div>
            <Button
              variant="primary"
              disabled={!canUpdate || !pendingCurrency || updateMutation.isPending}
              onClick={() => {
                setSaveError(null);
                setConfirmOpen(true);
              }}
              data-testid="save-currency-button"
            >
              {pendingCurrency ? `Change to ${pendingCurrency}` : "Select a currency"}
            </Button>
          </div>

          <div className={styles.currencyList} role="list" aria-label="Supported ISO 4217 currencies">
            {currencyRows.length === 0 ? (
              <p className={styles.mutedText}>No currencies matched &ldquo;{search}&rdquo;.</p>
            ) : (
              currencyRows.map((item) => {
                const isCurrent = item.code === currentCurrency;
                const isSelected = item.code === selectedCurrency;
                const hasDifferentDecimals = item.minorUnits !== currentMinorUnits;
                return (
                  <div
                    key={item.code}
                    role="listitem"
                    className={`${styles.currencyRow} ${isSelected ? styles.currencyRowSelected : ""}`}
                    data-testid={`currency-option-${item.code}`}
                  >
                    <div className={styles.currencyInfo}>
                      <div className={styles.currencyTitleRow}>
                        <Badge variant="mono">{item.code}</Badge>
                        <span className={styles.currencyLabel}>{item.name}</span>
                        <Badge variant="neutral">{`${item.minorUnits} decimals`}</Badge>
                        {isCurrent ? <Badge variant="success">Current</Badge> : null}
                      </div>
                      {hasDifferentDecimals ? (
                        <p className={styles.mutedText}>
                          {`Unavailable when amounts exist (${item.minorUnits} decimals vs ${currentCurrency}'s ${currentMinorUnits} decimals).`}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant={isSelected ? "primary" : "secondary"}
                      disabled={!canUpdate || isCurrent || updateMutation.isPending}
                      onClick={() => {
                        setSaveError(null);
                        setSelectedCurrency(item.code);
                      }}
                    >
                      {isCurrent ? "Active" : isSelected ? "Selected" : "Select"}
                    </Button>
                  </div>
                );
              })
            )}
          </div>
        </Stack>
      </Section>

      <Modal
        open={confirmOpen && Boolean(pendingCurrency)}
        onClose={() => {
          if (!updateMutation.isPending) setConfirmOpen(false);
        }}
        title={pendingCurrency ? `Change currency to ${pendingCurrency}?` : "Confirm currency change"}
        footer={
          <div className={styles.modalFooter}>
            <Button
              variant="secondary"
              disabled={updateMutation.isPending}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={updateMutation.isPending}
              onClick={() => void handleConfirmSave()}
              data-testid="confirm-currency-change-button"
            >
              Confirm Change
            </Button>
          </div>
        }
      >
        {pendingCurrency ? (
          <Stack gap="3">
            <p className={styles.mutedText}>
              Amounts are not converted. Everything recorded earlier will read as the new currency,
              and issued invoices keep what they printed.
            </p>
            <div className={styles.exampleBox} data-testid="currency-relabel-example">
              {formatCurrencyRelabelExample(currentCurrency, pendingCurrency)}
            </div>
          </Stack>
        ) : null}
      </Modal>
    </Stack>
  );
}
