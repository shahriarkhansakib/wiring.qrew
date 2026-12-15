"use client";

import React, { useState } from "react";
import { isApiError, useDeletePlan, useSubscriptionPlans } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, QrewIcon, Select, Stack } from "@/components/ui";
import { SUBSCRIPTION_PLAN_ERROR_CODES, type SubscriptionPlanDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { PLAN_PAGE } from "./plans-query";
import styles from "./PlanModals.module.css";
import { useTerms, getTerm } from "@/lib/terms";

export function DeletePlanModalContent({
  plan,
  onCancel,
}: {
  readonly plan: SubscriptionPlanDto;
  readonly onCancel: () => void;
}) {
  const terms = useTerms();
  const plansQuery = useSubscriptionPlans(PLAN_PAGE);
  const deletePlan = useDeletePlan();
  const { showToast, closeModal } = useUiFeedback();

  const allPlans = plansQuery.data?.items ?? [];
  const current = allPlans.find((p) => p.id === plan.id) ?? plan;
  const remainingPlans = allPlans.filter((p) => p.id !== plan.id);
  const [inUseMessage, setInUseMessage] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const enrolledCount = current.tenantCount;
  const needsReassign = enrolledCount > 0 || inUseMessage !== null;

  const defaultFallback =
    (remainingPlans.find((p) => p.key === "Enterprise") || remainingPlans[0])?.id ?? "";
  const [fallbackChoice, setFallbackChoice] = useState<string>("");
  const fallbackId = remainingPlans.some((p) => p.id === fallbackChoice)
    ? fallbackChoice
    : defaultFallback;
  const fallbackPlan = remainingPlans.find((p) => p.id === fallbackId);

  function handleConfirmDelete() {
    if (deletePlan.isPending) return;
    setDeleteError(null);
    deletePlan.mutate(
      { planId: plan.id, reassignTo: needsReassign && fallbackId ? fallbackId : undefined },
      {
        onSuccess: () => {
          closeModal();
          showToast(
            needsReassign && fallbackPlan
              ? `Removed "${plan.name}" and moved its ${terms.tenants} to ${fallbackPlan.name}`
              : `Removed custom tier "${plan.name}"`,
            "success"
          );
        },
        onError: (error) => {
          if (isApiError(error) && error.isNotFound) {
            closeModal();
            showToast("This plan was already deleted", "info");
            return;
          }
          if (isApiError(error) && error.code === SUBSCRIPTION_PLAN_ERROR_CODES.inUse) {
            setInUseMessage(error.details[0]?.message ?? error.message);
            return;
          }
          setDeleteError(
            isApiError(error) && error.isForbidden
              ? "You don't have permission to delete plans (platform.plan.retire)."
              : isApiError(error) && error.details[0]?.message
                ? `${error.details[0].message}. Choose another plan and try again.`
                : error.message
          );
          void plansQuery.refetch();
        },
      }
    );
  }

  return (
    <>
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="4">
          <div className={styles.deletePromptRow}>
            <div className={styles.deleteAlertIcon}>
              <QrewIcon name="alert" />
            </div>
            <div className={styles.deletePromptText}>
              Are you sure you want to remove the custom tier <strong>{plan.name}</strong> (
              {formatMoney(current.monthlyPriceMinor, current.currency)}/mo)? This action removes the
              tier from the catalog.
            </div>
          </div>

          {deleteError ? (
            <Alert variant="danger" title="Couldn't remove this tier" description={deleteError} />
          ) : null}

          {inUseMessage ? (
            <Alert
              variant="warning"
              title={`${terms.Tenants} still use this tier`}
              description={`${inUseMessage}. Choose where they move, then remove it again.`}
            />
          ) : null}

          {needsReassign && remainingPlans.length > 0 ? (
            <div className={styles.deleteReassignBox}>
              <div className={styles.deleteReassignTitle}>
                {enrolledCount > 0
                  ? `${enrolledCount} ${enrolledCount === 1 ? `${terms.tenant} is` : `${terms.tenants} are`} currently assigned to this tier`
                  : `${terms.Tenants} are currently assigned to this tier`}
              </div>
              <Select
                label={`Reassign affected ${getTerm("tenant", { count: enrolledCount })} to`}
                value={fallbackId}
                onChange={(event) => setFallbackChoice(event.target.value)}
                options={remainingPlans.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${formatMoney(p.monthlyPriceMinor, p.currency)}/mo)`,
                }))}
              />
            </div>
          ) : null}
        </Stack>
      </div>

      <div className="modal-footer">
        <div className={styles.deleteFooter}>
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleConfirmDelete}
            loading={deletePlan.isPending}
            disabled={deletePlan.isPending || plansQuery.isPending}
          >
            <QrewIcon name="trash" />
            <span>{deletePlan.isPending ? "Removing…" : "Remove Custom Tier"}</span>
          </Button>
        </div>
      </div>
    </>
  );
}
