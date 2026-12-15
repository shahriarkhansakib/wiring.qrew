"use client";

import React, { useMemo, useState } from "react";
import { isApiError, useResetPlans, useSubscriptionPlans, type ApiError } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, EmptyState, Skeleton, Stack, Tabs } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { SubscriptionPlanDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import { PlanCardsGrid } from "./PlanCardsGrid";
import { PlanEntitlementMatrix } from "./PlanEntitlementMatrix";
import { DeletePlanModalContent, PlanEditorModalContent } from "./PlanModals";
import { formatCount, formatTotals } from "./plans-helpers";
import { PLAN_PAGE } from "./plans-query";
import { PlanTenantsPanel } from "./PlanTenantsPanel";
import styles from "./PlansEntitlementsView.module.css";

function PlansSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={styles.skeletonGrid}>
      <span className="sr-only">Loading subscription plans…</span>
      {[0, 1, 2, 3].map((card) => (
        <div className={styles.skeletonCard} key={card} aria-hidden="true">
          <Skeleton width="50%" height="var(--space-6)" />
          <Skeleton width="80%" />
          <Skeleton variant="rect" height="var(--space-16)" />
          <Skeleton width="70%" />
          <Skeleton width="60%" />
          <Skeleton width="65%" />
        </div>
      ))}
    </div>
  );
}

export function PlansQueryError({
  error,
  resource,
  onRetry,
  retrying,
}: {
  readonly error: ApiError | Error;
  readonly resource: string;
  readonly onRetry: () => void;
  readonly retrying: boolean;
}) {
  if (isApiError(error) && error.isForbidden) {
    return (
      <Alert
        variant="warning"
        title={`You don't have access to ${resource}`}
        description="Viewing them needs the platform.plan.read permission. Ask a platform owner to grant it."
      />
    );
  }
  return (
    <Alert
      variant="danger"
      title={`Couldn't load ${resource}`}
      description={error.message}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
          Retry
        </Button>
      }
    />
  );
}

export function PlansEntitlementsView() {
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();
  const t = useTerms();
  const plansQuery = useSubscriptionPlans(PLAN_PAGE);
  const resetPlans = useResetPlans();

  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [activeTab, setActiveTab] = useState<"tiers" | "matrix" | "tenants">("tiers");
  const [tenantPlanFilter, setTenantPlanFilter] = useState<string>("all");

  const plans = useMemo(() => plansQuery.data?.items ?? [], [plansQuery.data]);
  const meta = plansQuery.data?.meta;

  const stats = useMemo(() => {
    const monthlyTotals = new Map<string, number>();
    let totalSeats = 0;
    let totalBranches = 0;
    let activeSubscribers = 0;

    for (const plan of plans) {
      const count = plan.tenantCount;
      activeSubscribers += count;
      if (count > 0) {
        monthlyTotals.set(
          plan.currency,
          (monthlyTotals.get(plan.currency) ?? 0) + plan.monthlyPriceMinor * count
        );
      }
      totalSeats += plan.quotas.staff < 999 ? plan.quotas.staff * count : count * 200;
      totalBranches += plan.quotas.offices < 999 ? plan.quotas.offices * count : count * 25;
    }

    return {
      monthlyRevenue: formatTotals(monthlyTotals),
      activeSubscribers,
      totalSeats,
      totalBranches,
    };
  }, [plans]);

  function openDeletePlanModal(plan: SubscriptionPlanDto) {
    openModal({
      title: `Remove Tier — ${plan.name}`,
      content: <DeletePlanModalContent key={`delete-${plan.id}`} plan={plan} onCancel={closeModal} />,
    });
  }

  function openCreatePlanModal() {
    openModal({
      title: "Create Custom Subscription Tier",
      maxWidth: "920px",
      content: <PlanEditorModalContent key="create-plan" existingPlan={null} onCancel={closeModal} />,
    });
  }

  function openEditPlanModal(plan: SubscriptionPlanDto) {
    openModal({
      title: `Edit Subscription Plan — ${plan.name}`,
      maxWidth: "920px",
      content: (
        <PlanEditorModalContent
          key={plan.id}
          existingPlan={plan}
          onCancel={closeModal}
          onRequestDelete={openDeletePlanModal}
        />
      ),
    });
  }

  function handleResetCatalog() {
    confirmDialog({
      title: "Reset Plan Catalog to Defaults?",
      message:
        `This will restore Starter, Standard, Professional, and Enterprise pricing and quotas to factory defaults and remove any custom tiers (enrolled ${t.tenants} will safely fall back to Enterprise).`,
      confirmText: "Reset Defaults",
      confirmClass: "btn-danger",
      icon: "refresh",
      onConfirm: () => {
        resetPlans.mutate(undefined, {
          onSuccess: () => showToast("Subscription plans restored to default catalog", "success"),
          onError: (err) =>
            showToast(
              isApiError(err) && err.isForbidden
                ? "You don't have permission to reset plans (platform.plan.update)."
                : err.message,
              "danger"
            ),
        });
      },
    });
  }

  function viewPlanTenants(planId: string) {
    setTenantPlanFilter(planId);
    setActiveTab("tenants");
  }

  return (
    <Stack direction="vertical" gap="6">
      <div className={styles.hero}>
        <div className={styles.heroTop}>
          <div>
            <div className={styles.heroEyebrow}>
              <QrewIcon name="shield" size={14} />
              <span>Commercial Catalog &amp; Quotas</span>
            </div>
            <h1 className={styles.heroTitle}>Plans &amp; Entitlements</h1>
            <p className={styles.heroSubtitle}>
              Configure subscription pricing tiers, {t.office} &amp; staff quotas, and feature
              entitlements across all platform {t.tenants}.
            </p>
          </div>
          <div className={styles.heroActions}>
            <Button
              type="button"
              variant="secondary"
              onClick={handleResetCatalog}
              loading={resetPlans.isPending}
              disabled={resetPlans.isPending}
            >
              <QrewIcon name="refresh" />
              <span>Reset Defaults</span>
            </Button>
            <Button type="button" variant="primary" onClick={openCreatePlanModal}>
              <QrewIcon name="plus" />
              <span>Create Custom Plan</span>
            </Button>
          </div>
        </div>

        <div className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Catalog Tiers</div>
            <div className={styles.kpiValue}>{plans.length}</div>
            <div className={styles.kpiSub}>
              {plans.filter((p) => !p.isCustom).length} built-in ·{" "}
              {plans.filter((p) => p.isCustom).length} custom
            </div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Enrolled {t.Tenants}</div>
            <div className={styles.kpiValue}>{formatCount(stats.activeSubscribers)}</div>
            <div className={styles.kpiSub}>Active organizations across tiers</div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Est. Monthly Run Rate</div>
            <div className={styles.kpiValue}>{stats.monthlyRevenue}</div>
            <div className={styles.kpiSub}>Summed per plan currency</div>
          </div>
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Provisioned Capacity</div>
            <div className={styles.kpiValue}>{formatCount(stats.totalSeats)} seats</div>
            <div className={styles.kpiSub}>{formatCount(stats.totalBranches)} {t.office} slots</div>
          </div>
        </div>
      </div>

      {plansQuery.isPending ? (
        <PlansSkeleton />
      ) : plansQuery.isError ? (
        <PlansQueryError
          error={plansQuery.error}
          resource="subscription plans"
          onRetry={() => void plansQuery.refetch()}
          retrying={plansQuery.isFetching}
        />
      ) : plans.length === 0 ? (
        <EmptyState
          title="No subscription plans yet"
          description="Create a custom plan or reset the catalog to factory defaults."
          action={
            <div className={styles.heroActions}>
              <Button type="button" variant="primary" onClick={openCreatePlanModal}>
                Create Custom Plan
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleResetCatalog}
                loading={resetPlans.isPending}
              >
                Reset Defaults
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {meta && meta.totalItems > plans.length ? (
            <div className={styles.truncatedNote}>
              Showing {plans.length} of {meta.totalItems} plans.
            </div>
          ) : null}

          <div className={styles.controlsBar}>
            <Tabs
              activeId={activeTab}
              onChange={(id) => setActiveTab(id as "tiers" | "matrix" | "tenants")}
              items={[
                { id: "tiers", label: "Subscription Tiers", badge: plans.length },
                { id: "matrix", label: "Capability Matrix" },
                { id: "tenants", label: `Enrolled ${t.Tenants}`, badge: stats.activeSubscribers },
              ]}
            />

            {activeTab === "tiers" ? (
              <div className={styles.billingToggle} role="group" aria-label="Billing cycle">
                <Button
                  type="button"
                  size="sm"
                  variant={billingCycle === "monthly" ? "primary" : "ghost"}
                  onClick={() => setBillingCycle("monthly")}
                >
                  Monthly
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={billingCycle === "annual" ? "primary" : "ghost"}
                  onClick={() => setBillingCycle("annual")}
                >
                  Annual Billing
                </Button>
              </div>
            ) : null}
          </div>

          {activeTab === "tiers" ? (
            <PlanCardsGrid
              plans={plans}
              billingCycle={billingCycle}
              onEditPlan={openEditPlanModal}
              onViewPlanTenants={viewPlanTenants}
              onDeletePlan={openDeletePlanModal}
            />
          ) : activeTab === "matrix" ? (
            <PlanEntitlementMatrix plans={plans} />
          ) : (
            <PlanTenantsPanel
              plans={plans}
              planFilter={tenantPlanFilter}
              onPlanFilterChange={setTenantPlanFilter}
              onEditPlan={openEditPlanModal}
            />
          )}
        </>
      )}
    </Stack>
  );
}
