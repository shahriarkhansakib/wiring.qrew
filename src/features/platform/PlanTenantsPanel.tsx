"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { isApiError, usePlanTenants, type PlanTenantsState } from "@/api";
import type { PlatformTenantListItemDto, SubscriptionPlanDto } from "@/contracts";
import { Alert, Badge, Button, Select, Skeleton } from "@/components/ui";
import { StatusBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import { formatMoney } from "@/lib/money";
import { routes } from "@/lib/routes";

/**
 * Plans & Entitlements → "Tenants Distribution": the tenants on each plan, read per plan
 * from `GET /subscription-plans/{planId}/tenants`. Each plan has its own loading, empty,
 * error (Retry) and forbidden state.
 */

const TENANT_PAGE = { page: 1, pageSize: 100 } as const;

function statusLabel(status: string): string {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : status;
}

function quota(value: number, unlimitedFrom: number): string {
  return value >= unlimitedFrom ? "Unlimited" : value.toLocaleString("en-US");
}

function PlanTenantRows({ tenants }: { tenants: PlatformTenantListItemDto[] }) {
  return (
    <div className="table-responsive">
      <table className="plan-tenants-table">
        <thead>
          <tr>
            <th scope="col">Tenant Organization</th>
            <th scope="col">Status</th>
            <th scope="col">Offices</th>
            <th scope="col">Members</th>
            <th scope="col">Since</th>
          </tr>
        </thead>
        <tbody>
          {tenants.map((tenant) => (
            <tr key={tenant.id}>
              <td>
                <div className="plan-tenants-name">{tenant.name}</div>
                <div className="plan-tenants-owner">{tenant.ownerName || "Owner not assigned"}</div>
              </td>
              <td>
                <StatusBadge status={statusLabel(tenant.lifecycleStatus)} />
              </td>
              <td className="plan-tenants-num">{tenant.officeCount}</td>
              <td className="plan-tenants-num">{tenant.memberCount}</td>
              <td className="plan-tenants-date">{tenant.createdAt.slice(0, 10)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanTenantsBody({ state }: { state: PlanTenantsState | undefined }) {
  if (!state || state.isPending) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" className="plan-tenants-loading">
        <span className="sr-only">Loading tenants…</span>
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
          title="You don't have access to this plan's tenants"
          description="Viewing them needs the platform:plans:read permission."
        />
      );
    }
    return (
      <Alert
        variant="danger"
        title="Couldn't load this plan's tenants"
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
    return <p className="plan-tenants-empty">No tenants are on this plan.</p>;
  }
  return (
    <>
      <PlanTenantRows tenants={page.items} />
      {page.meta.totalItems > page.items.length ? (
        <p className="plan-tenants-more">
          Showing the first {page.items.length} of {page.meta.totalItems} tenants.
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
  plans: SubscriptionPlanDto[];
  /** `all` or a plan id. */
  planFilter: string;
  onPlanFilterChange: (value: string) => void;
  onEditPlan: (plan: SubscriptionPlanDto) => void;
}) {
  const selected = plans.some((p) => p.id === planFilter) ? planFilter : "all";
  const shownPlans = useMemo(
    () => (selected === "all" ? plans : plans.filter((p) => p.id === selected)),
    [plans, selected]
  );
  const shownPlanIds = useMemo(() => shownPlans.map((p) => p.id), [shownPlans]);
  const tenantsByPlan = usePlanTenants(shownPlanIds, TENANT_PAGE);
  const totalTenants = plans.reduce((sum, p) => sum + p.tenantCount, 0);

  const options = [
    { value: "all", label: `All plans (${totalTenants} tenants)` },
    ...plans.map((p) => ({ value: p.id, label: `${p.name} (${p.tenantCount})` })),
  ];

  return (
    <section className="plan-tenants" aria-labelledby="plan-tenants-title">
      <header className="plan-tenants-header">
        <div className="plan-tenants-heading">
          <h3 id="plan-tenants-title" className="plan-tenants-title">
            Tenant Plan Allocations
          </h3>
          <p className="plan-tenants-desc">The tenants on each subscription tier, with its fee and quotas.</p>
        </div>
        <div className="plan-tenants-controls">
          <Select
            aria-label="Show tenants on"
            size="sm"
            value={selected}
            options={options}
            onChange={(event) => onPlanFilterChange(event.target.value)}
          />
          <Link href={routes.platform("tenants")} className="btn btn-secondary plan-tenants-link">
            Manage Tenants &rarr;
          </Link>
        </div>
      </header>

      {shownPlans.map((plan) => (
        <article key={plan.id} className="plan-tenants-group" aria-label={`${plan.name} tenants`}>
          <div className="plan-tenants-group-header">
            <div className="plan-tenants-group-identity">
              <Badge variant={plan.isPopular ? "accent" : "neutral"}>
                {plan.isPopular ? <span aria-hidden="true">★ </span> : null}
                {plan.name}
              </Badge>
              <span className="plan-tenants-fee">
                {formatMoney(plan.monthlyPriceMinor, plan.currency)}/mo
              </span>
              <span className="plan-tenants-quota">
                {quota(plan.quotas.offices, 999)} Offices &bull; {quota(plan.quotas.staff, 999)} Seats
              </span>
            </div>
            <div className="plan-tenants-group-actions">
              <span className="plan-tenants-count">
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
