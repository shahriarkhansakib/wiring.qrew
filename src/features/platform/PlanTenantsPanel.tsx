"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { isApiError, usePlanTenants, type PlanTenantsState } from "@/api";
import { Alert, Badge, Button, Select, Skeleton } from "@/components/ui";
import { StatusBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import type { PlatformTenantListItemDto, SubscriptionPlanDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { routes } from "@/lib/routes";
import styles from "./PlanTenantsPanel.module.css";
import { useTerms } from "@/lib/terms";

const TENANT_PAGE = { page: 1, pageSize: 100 } as const;

function statusLabel(status: string): string {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : status;
}

function quota(value: number, unlimitedFrom: number): string {
  return value >= unlimitedFrom ? "Unlimited" : value.toLocaleString("en-US");
}

function PlanTenantRows({ tenants }: { readonly tenants: readonly PlatformTenantListItemDto[] }) {
  const terms = useTerms();
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{terms.Tenant} Organization</th>
            <th scope="col">Status</th>
            <th scope="col">{terms.Offices}</th>
            <th scope="col">{terms.Members}</th>
            <th scope="col">Since</th>
          </tr>
        </thead>
        <tbody>
          {tenants.map((tenant) => (
            <tr key={tenant.id}>
              <td>
                <div className={styles.link}>{tenant.name}</div>
                <div className={styles.owner}>{tenant.ownerName || "Owner not assigned"}</div>
              </td>
              <td>
                <StatusBadge status={statusLabel(tenant.lifecycleStatus ?? tenant.status)} />
              </td>
              <td className={styles.num}>{tenant.officeCount}</td>
              <td className={styles.num}>{tenant.memberCount}</td>
              <td className={styles.date}>{tenant.createdAt.slice(0, 10)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanTenantsBody({ state }: { readonly state: PlanTenantsState | undefined }) {
  const terms = useTerms();
  if (!state || state.isPending) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" className={styles.loading}>
        <span className="sr-only">Loading {terms.tenants}…</span>
        <Skeleton width="70%" />
        <Skeleton width="55%" />
      </div>
    );
  }
  if (state.error && !state.data) {
    if (isApiError(state.error) && state.error.isForbidden) {
      return (
        <Alert
          variant="warning"
          title={`You don't have access to this plan's ${terms.tenants}`}
          description="Viewing them needs the platform.plan.read permission."
        />
      );
    }
    return (
      <Alert
        variant="danger"
        title={`Couldn't load this plan's ${terms.tenants}`}
        description={state.error.message}
        action={
          <Button variant="secondary" size="sm" onClick={state.refetch} loading={state.isFetching}>
            Retry
          </Button>
        }
      />
    );
  }
  const page = state.data;
  if (!page || page.items.length === 0) {
    return <p className={styles.empty}>No {terms.tenants} are on this plan.</p>;
  }
  return (
    <>
      <PlanTenantRows tenants={page.items} />
      {page.meta.totalItems > page.items.length ? (
        <p className={styles.more}>
          Showing the first {page.items.length} of {page.meta.totalItems} {terms.tenants}.
        </p>
      ) : null}
    </>
  );
}

export function PlanTenantsPanel({
  plans,
  planFilter,
  onPlanFilterChange,
  onEditPlan,
}: {
  readonly plans: readonly SubscriptionPlanDto[];
  readonly planFilter: string;
  readonly onPlanFilterChange: (value: string) => void;
  readonly onEditPlan: (plan: SubscriptionPlanDto) => void;
}) {
  const terms = useTerms();
  const selected = plans.some((p) => p.id === planFilter) ? planFilter : "all";
  const shownPlans = useMemo(
    () => (selected === "all" ? plans : plans.filter((p) => p.id === selected)),
    [plans, selected]
  );
  const shownPlanIds = useMemo(() => shownPlans.map((p) => p.id), [shownPlans]);
  const tenantsByPlan = usePlanTenants(shownPlanIds, TENANT_PAGE);
  const totalTenants = plans.reduce((sum, p) => sum + p.tenantCount, 0);

  const options = [
    { value: "all", label: `All plans (${totalTenants} ${terms.tenants})` },
    ...plans.map((p) => ({ value: p.id, label: `${p.name} (${p.tenantCount})` })),
  ];

  return (
    <section className={styles.root} aria-labelledby="plan-tenants-title">
      <header className={styles.header}>
        <div>
          <h3 id="plan-tenants-title" className={styles.title}>
            {terms.Tenant} Plan Allocations
          </h3>
          <p className={styles.desc}>
            The {terms.tenants} on each subscription tier, with its fee and quotas.
          </p>
        </div>
        <div className={styles.controls}>
          <Select
            aria-label={`Show ${terms.tenants} on`}
            size="sm"
            value={selected}
            options={options}
            onChange={(event) => onPlanFilterChange(event.target.value)}
          />
          <Link href={routes.platform("tenants")} className={styles.link}>
            Manage {terms.Tenants} &rarr;
          </Link>
        </div>
      </header>

      {shownPlans.map((plan) => (
        <article key={plan.id} className={styles.group} aria-label={`${plan.name} ${terms.tenants}`}>
          <div className={styles.groupHeader}>
            <div className={styles.groupIdentity}>
              <Badge variant={plan.isPopular ? "accent" : "neutral"}>
                {plan.isPopular ? <span aria-hidden="true">★ </span> : null}
                {plan.name}
              </Badge>
              <span className={styles.fee}>
                {formatMoney(plan.monthlyPriceMinor, plan.currency)}/mo
              </span>
              <span className={styles.date}>
                {quota(plan.quotas.offices, 999)} {terms.Offices} &bull; {quota(plan.quotas.staff, 999)}{" "}
                Seats
              </span>
            </div>
            <div className={styles.groupActions}>
              <span className={styles.count}>
                {plan.tenantCount} {plan.tenantCount === 1 ? "tenant" : "tenants"}
              </span>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<QrewIcon name="edit" />}
                onClick={() => onEditPlan(plan)}
                aria-label={`Edit ${plan.name}`}
              >
                Edit Tier
              </Button>
            </div>
          </div>
          <PlanTenantsBody state={tenantsByPlan[plan.id]} />
        </article>
      ))}
    </section>
  );
}
