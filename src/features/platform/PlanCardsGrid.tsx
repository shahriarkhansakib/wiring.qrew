"use client";

import React from "react";
import { Badge, Button, QrewIcon } from "@/components/ui";
import type { SubscriptionPlanDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { formatCount } from "./plans-helpers";
import styles from "./PlansEntitlementsView.module.css";
import { useTerms, getTerm } from "@/lib/terms";

interface PlanCardsGridProps {
  readonly plans: readonly SubscriptionPlanDto[];
  readonly billingCycle: "monthly" | "annual";
  readonly onEditPlan: (plan: SubscriptionPlanDto) => void;
  readonly onViewPlanTenants: (planId: string) => void;
  readonly onDeletePlan: (plan: SubscriptionPlanDto) => void;
}

export function PlanCardsGrid({
  plans,
  billingCycle,
  onEditPlan,
  onViewPlanTenants,
  onDeletePlan,
}: PlanCardsGridProps) {
  const terms = useTerms();
  return (
    <div className={styles.tierGrid}>
      {plans.map((plan) => {
        const isPop = Boolean(plan.isPopular);
        const hasCustomColor = Boolean(plan.accentColor);
        const tierColor = plan.accentColor || (isPop ? "var(--accent-default)" : "");
        const price = billingCycle === "annual" ? plan.annualPriceMinor : plan.monthlyPriceMinor;
        const billingSuffix =
          billingCycle === "annual" ? "/mo (billed annually)" : "/mo (billed monthly)";
        const tenantsCount = plan.tenantCount;

        const cardClass = [
          styles.tierCard,
          isPop ? styles.tierCardPopular : hasCustomColor ? styles.tierCardCustomAccent : "",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <div
            key={plan.id}
            className={cardClass}
            style={{ "--local-tier-color": tierColor || "var(--accent-default)" }}
          >
            {isPop ? (
              <div className={styles.cardPopularPill}>&#9733; {plan.badge || "Best Choice"}</div>
            ) : plan.badge ? (
              <div
                className={styles.cardBadge}
                style={{
                  "--local-badge-bg": hasCustomColor ? tierColor : "var(--text-primary)",
                  "--local-badge-fg": hasCustomColor
                    ? "var(--text-on-accent)"
                    : "var(--bg-surface)",
                }}
              >
                {plan.badge}
              </div>
            ) : null}

            <div>
              <div className={styles.tierHeader}>
                <div>
                  <div className={styles.tierNameRow}>
                    <h3 className={styles.tierName}>{plan.name}</h3>
                    {plan.isCustom ? <Badge variant="info">Custom</Badge> : null}
                  </div>
                  <div className={styles.tierTagline}>{plan.tagline || ""}</div>
                </div>
                <Badge variant="neutral">
                  {tenantsCount} {tenantsCount === 1 ? "tenant" : "tenants"}
                </Badge>
              </div>

              <div className={styles.priceBox}>
                <div className={styles.priceAmount}>{formatMoney(price, plan.currency)}</div>
                <div className={styles.priceSuffix}>{billingSuffix}</div>
              </div>

              <div className={styles.quotaGrid}>
                <div className={styles.quotaBox}>
                  <div className={styles.quotaLabel}>{terms.Offices}</div>
                  <div className={styles.quotaVal}>
                    {plan.quotas.offices >= 999 ? "Unlimited" : formatCount(plan.quotas.offices)}
                  </div>
                </div>
                <div className={styles.quotaBox}>
                  <div className={styles.quotaLabel}>Staff Seats</div>
                  <div className={styles.quotaVal}>
                    {plan.quotas.staff >= 999 ? "Unlimited" : formatCount(plan.quotas.staff)}
                  </div>
                </div>
                <div className={styles.quotaBox}>
                  <div className={styles.quotaLabel}>Storage</div>
                  <div className={styles.quotaVal}>
                    {plan.quotas.storageGB >= 1000
                      ? `${plan.quotas.storageGB / 1000} TB`
                      : `${plan.quotas.storageGB} GB`}
                  </div>
                </div>
                <div className={styles.quotaBox}>
                  <div className={styles.quotaLabel}>Invoices / Mo</div>
                  <div className={styles.quotaVal}>
                    {plan.quotas.invoicesPerMonth >= 9999
                      ? "Unlimited"
                      : formatCount(plan.quotas.invoicesPerMonth)}
                  </div>
                </div>
              </div>

              <ul className={styles.entitlementList}>
                {plan.entitlements.slice(0, 6).map((ent) => (
                  <li
                    key={ent.name}
                    className={`${styles.entitlementItem}${ent.included ? "" : ` ${styles.entitlementItemMuted}`}`}
                  >
                    <span
                      className={
                        ent.included ? styles.entitlementIconOk : styles.entitlementIconOff
                      }
                    >
                      <QrewIcon name={ent.included ? "check" : "close"} size={14} />
                    </span>
                    <span>{ent.name}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.cardActions}>
              <Button
                type="button"
                variant={isPop ? "primary" : "secondary"}
                onClick={() => onEditPlan(plan)}
                className={`${styles.editTierBtn}${isPop && hasCustomColor ? ` ${styles.editTierBtnPopular}` : ""}`}
              >
                <QrewIcon name="edit" />
                <span>Edit Pricing &amp; Quotas</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onViewPlanTenants(plan.id)}
                className={styles.cardSecondaryBtn}
              >
                <span>
                  View {tenantsCount} Enrolled {getTerm("tenant", { count: tenantsCount, capitalize: true })} &rarr;
                </span>
              </Button>
              {plan.isCustom ? (
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => onDeletePlan(plan)}
                  className={styles.cardSecondaryBtn}
                >
                  <QrewIcon name="trash" />
                  <span>Remove Custom Tier</span>
                </Button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
