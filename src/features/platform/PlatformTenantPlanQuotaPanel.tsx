"use client";

import React, { useMemo } from "react";
import { useSubscriptionPlans } from "@/api";
import { Alert, Badge, Grid, Section, Skeleton, Stack } from "@/components/ui";
import type { PlatformTenantListItemDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformTenantPlanQuotaPanelProps {
  readonly tenant: PlatformTenantListItemDto;
}

export function PlatformTenantPlanQuotaPanel({ tenant }: PlatformTenantPlanQuotaPanelProps) {
  const t = useTerms();
  const plansQuery = useSubscriptionPlans();

  const plan = useMemo(() => {
    const items = plansQuery.data?.items ?? [];
    return items.find((p) => p.key.toLowerCase() === tenant.planKey.toLowerCase()) ?? null;
  }, [plansQuery.data, tenant.planKey]);

  return (
    <Section
      title="Plan & Quota"
      description={`Read-only subscription plan and resource quotas for this ${t.tenant}.`}
    >
      {plansQuery.isLoading ? (
        <Skeleton height="96px" />
      ) : plansQuery.isError ? (
        <Alert
          variant="warning"
          title="Unable to load plan details"
          description={`Showing basic plan key (${tenant.planKey}).`}
        />
      ) : !plan ? (
        <p className={styles.quotaText}>
          {`Plan: ${tenant.planKey} · ${tenant.officeCount} ${tenant.officeCount === 1 ? t.office : t.offices} · ${tenant.memberCount} ${tenant.memberCount === 1 ? t.member : t.members}`}
        </p>
      ) : (
        <Stack gap="3">
          <div className={styles.moduleTitleRow}>
            <span className={styles.moduleName}>{plan.name}</span>
            <Badge variant="accent">{plan.key}</Badge>
            <Badge variant="neutral">
              {`${formatMoney(plan.monthlyPriceMinor, plan.currency)}/mo`}
            </Badge>
            <Badge variant="neutral">{`SLA: ${plan.supportSla}`}</Badge>
          </div>
          <Grid columns={{ base: 2, sm: 3, lg: 3 }} gap="3">
            <div className={styles.quotaStat}>
              <span className={styles.quotaStatLabel}>{t.Offices}</span>
              <span className={styles.quotaStatValue}>
                {`${tenant.officeCount} / ${plan.quotas.offices}`}
              </span>
            </div>
            <div className={styles.quotaStat}>
              <span className={styles.quotaStatLabel}>{t.Members}</span>
              <span className={styles.quotaStatValue}>
                {`${tenant.memberCount} / ${plan.quotas.staff}`}
              </span>
            </div>
            <div className={styles.quotaStat}>
              <span className={styles.quotaStatLabel}>Clients quota</span>
              <span className={styles.quotaStatValue}>{plan.quotas.clients}</span>
            </div>
            <div className={styles.quotaStat}>
              <span className={styles.quotaStatLabel}>Storage</span>
              <span className={styles.quotaStatValue}>{`${plan.quotas.storageGB} GB`}</span>
            </div>
            <div className={styles.quotaStat}>
              <span className={styles.quotaStatLabel}>Monthly invoices</span>
              <span className={styles.quotaStatValue}>{plan.quotas.invoicesPerMonth}</span>
            </div>
          </Grid>
        </Stack>
      )}
    </Section>
  );
}
