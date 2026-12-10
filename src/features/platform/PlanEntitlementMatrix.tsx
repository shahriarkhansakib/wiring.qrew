"use client";

import React from "react";
import { QrewIcon } from "@/components/ui";
import type { SubscriptionPlanDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { buildMatrixRows } from "./plans-helpers";
import styles from "./PlansEntitlementsView.module.css";

interface PlanEntitlementMatrixProps {
  readonly plans: readonly SubscriptionPlanDto[];
}

export function PlanEntitlementMatrix({ plans }: PlanEntitlementMatrixProps) {
  const matrixRows = buildMatrixRows(plans);

  return (
    <div className={styles.matrixCard}>
      <div className={styles.matrixHeader}>
        <h3 className={styles.matrixTitle}>Entitlements &amp; Feature Comparison Matrix</h3>
        <p className={styles.matrixSubtitle}>
          Side-by-side comparison of quotas, security entitlements, and service tier SLA guarantees.
        </p>
      </div>

      <div className={styles.matrixTableWrap}>
        <table className={styles.matrixTable}>
          <thead>
            <tr>
              <th className={styles.matrixColFeature}>Feature / Capability</th>
              {plans.map((p) => (
                <th
                  key={p.id}
                  className={`${styles.matrixColPlan}${p.isPopular ? ` ${styles.matrixColPlanPopular}` : ""}`}
                >
                  <div>{p.name}</div>
                  <div className={styles.matrixPlanSub}>
                    {formatMoney(p.monthlyPriceMinor, p.currency)}/mo
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrixRows.map((feat, idx) => (
              <tr
                key={`${feat.category}-${feat.name}-${idx}`}
                className={idx % 2 === 1 ? styles.matrixRowAlt : undefined}
              >
                <td>
                  <div>{feat.name}</div>
                  <div className={styles.matrixCatSub}>{feat.category}</div>
                </td>
                {plans.map((p) => {
                  const rawValue = feat.getter
                    ? feat.getter(p)
                    : p.entitlements.some(
                        (e) =>
                          e.name.toLowerCase() === feat.entitlement?.toLowerCase() && e.included
                      );
                  return (
                    <td
                      key={p.id}
                      className={`${styles.matrixCell}${p.isPopular ? ` ${styles.matrixColPlanPopular}` : ""}`}
                    >
                      {typeof rawValue === "boolean" ? (
                        <span
                          className={
                            rawValue ? styles.entitlementIconOk : styles.entitlementIconOff
                          }
                        >
                          <QrewIcon name={rawValue ? "check" : "close"} size={15} />
                        </span>
                      ) : (
                        rawValue
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
