"use client";

import React, { useId, useMemo, useState } from "react";
import { isApiError, useCreatePlan, useSubscriptionPlans, useUpdatePlan } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert } from "@/components/ui";
import {
  CURRENCY_CODES,
  type CreateSubscriptionPlanRequest,
  type PlanEntitlementDto,
  type SubscriptionPlanDto,
  type UpdateSubscriptionPlanRequest,
} from "@/contracts";
import { currencyName, formatMoney, minorToInputValue, parseMajorInput } from "@/lib/money";
import { DEFAULT_PLAN_ACCENT, POPULAR_PLAN_ACCENT } from "@/lib/plan-colors";
import { PlanEditorEntitlementsSection } from "./PlanEditorEntitlementsSection";
import { PlanEditorFooter } from "./PlanEditorFooter";
import { PlanEditorIdentityCard } from "./PlanEditorIdentityCard";
import { PlanEditorTopBar } from "./PlanEditorTopBar";
import {
  DEFAULT_PLAN_CURRENCY,
  describeSaveError,
  getBaselineEntitlements,
  parseQuota,
  type FieldErrors,
  type PlanFormField,
} from "./plans-helpers";
import { PLAN_PAGE } from "./plans-query";
import styles from "./PlanModals.module.css";

export function PlanEditorModalContent({
  existingPlan,
  onCancel,
  onRequestDelete,
}: {
  readonly existingPlan: SubscriptionPlanDto | null;
  readonly onCancel: () => void;
  readonly onRequestDelete?: (plan: SubscriptionPlanDto) => void;
}) {
  const plansQuery = useSubscriptionPlans(PLAN_PAGE);
  const createPlan = useCreatePlan();
  const updatePlan = useUpdatePlan();
  const saving = createPlan.isPending || updatePlan.isPending;
  const { showToast, closeModal } = useUiFeedback();
  const formId = useId();
  const fieldId = (field: PlanFormField) => `${formId}-${field}`;
  const errorId = (field: PlanFormField) => `${formId}-${field}-error`;
  const isCreate = !existingPlan;
  const canEditName = isCreate || Boolean(existingPlan?.isCustom);
  const isCustomTier = isCreate || Boolean(existingPlan?.isCustom);

  const [name, setName] = useState(existingPlan?.name || "");
  const [tagline, setTagline] = useState(existingPlan?.tagline || "");
  const [currency, setCurrency] = useState(existingPlan?.currency ?? DEFAULT_PLAN_CURRENCY);
  const [monthlyPrice, setMonthlyPrice] = useState(
    existingPlan ? minorToInputValue(existingPlan.monthlyPriceMinor, existingPlan.currency) : "249"
  );
  const [annualPrice, setAnnualPrice] = useState(
    existingPlan ? minorToInputValue(existingPlan.annualPriceMinor, existingPlan.currency) : "199"
  );
  const [isPopular, setIsPopular] = useState(Boolean(existingPlan?.isPopular));
  const [badge, setBadge] = useState(existingPlan?.badge || (isCreate ? "Custom Tier" : ""));
  const [accentColor, setAccentColor] = useState(
    (existingPlan?.accentColor || (isCreate ? DEFAULT_PLAN_ACCENT : "")).toUpperCase()
  );
  const [offices, setOffices] = useState(String(existingPlan?.quotas.offices ?? 10));
  const [staff, setStaff] = useState(String(existingPlan?.quotas.staff ?? 50));
  const [storageGB, setStorageGB] = useState(String(existingPlan?.quotas.storageGB ?? 250));
  const [invoicesPerMonth, setInvoicesPerMonth] = useState(
    String(existingPlan?.quotas.invoicesPerMonth ?? 2500)
  );
  const [auditRetention, setAuditRetention] = useState(existingPlan?.auditRetention || "1 Year");
  const [supportSla, setSupportSla] = useState(existingPlan?.supportSla || "4h Priority");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [entitlements, setEntitlements] = useState<PlanEntitlementDto[]>(() => {
    if (existingPlan && existingPlan.entitlements.length > 0) {
      return existingPlan.entitlements.map((e) => ({ name: e.name, included: Boolean(e.included) }));
    }
    return getBaselineEntitlements(plansQuery.data?.items ?? []);
  });
  const [newFeatureName, setNewFeatureName] = useState("");

  const effectiveColor = accentColor || (isPopular ? POPULAR_PLAN_ACCENT : DEFAULT_PLAN_ACCENT);
  const monthlyParsed = parseMajorInput(monthlyPrice, currency);
  const annualParsed = parseMajorInput(annualPrice, currency);
  const monthlyMinor = monthlyParsed.ok ? monthlyParsed.minor : null;
  const annualMinor = annualParsed.ok ? annualParsed.minor : null;
  const savingsPct =
    monthlyMinor !== null && annualMinor !== null && monthlyMinor > 0 && annualMinor < monthlyMinor
      ? Math.round(((monthlyMinor - annualMinor) * 100) / monthlyMinor)
      : null;
  const currencyOptions = useMemo(
    () => CURRENCY_CODES.map((code) => ({ value: code, label: `${code} — ${currencyName(code)}` })),
    []
  );

  function handleToggleBestChoice(next: boolean) {
    setIsPopular(next);
    if (next && (!badge.trim() || badge.trim() === "Custom Tier")) {
      setBadge("Best Choice");
    }
  }

  function handleAddFeature() {
    const val = newFeatureName.trim();
    if (!val) return;
    if (entitlements.some((e) => e.name.toLowerCase() === val.toLowerCase())) {
      showToast("That feature is already in the list", "warning");
      return;
    }
    setEntitlements((prev) => [...prev, { name: val, included: true }]);
    setNewFeatureName("");
  }

  function handleSave(e?: React.FormEvent) {
    e?.preventDefault();
    if (saving) return;
    const trimmedName = name.trim();

    const errors: FieldErrors = {};
    if (canEditName && !trimmedName) errors.name = "Enter a tier name";
    if (!monthlyParsed.ok) errors.monthlyPrice = monthlyParsed.message;
    if (!annualParsed.ok) errors.annualPrice = annualParsed.message;
    const quotaInputs = { offices, staff, storageGB, invoicesPerMonth } as const;
    const quotas: Partial<Record<keyof typeof quotaInputs, number>> = {};
    (Object.keys(quotaInputs) as (keyof typeof quotaInputs)[]).forEach((field) => {
      const value = parseQuota(quotaInputs[field]);
      if (value === null) errors[field] = "Enter a whole number of 1 or more";
      else quotas[field] = value;
    });
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0 || monthlyMinor === null || annualMinor === null) return;

    const shared = {
      tagline: tagline.trim(),
      badge: badge.trim(),
      accentColor: accentColor || null,
      currency,
      monthlyPriceMinor: monthlyMinor,
      annualPriceMinor: annualMinor,
      isPopular,
      quotas,
      entitlements,
    };
    const onError = (error: Error) => {
      if (isApiError(error) && error.isNotFound) {
        closeModal();
        showToast("This plan was deleted by someone else. The list is refreshed.", "warning");
        return;
      }
      const described = describeSaveError(error);
      setFieldErrors(described.fields);
      setFormError(described.form);
    };

    if (isCreate) {
      const body: CreateSubscriptionPlanRequest = {
        ...shared,
        name: trimmedName,
        key: trimmedName,
        auditRetention: auditRetention.trim() || "1 Year",
        supportSla: supportSla.trim() || "4h Priority",
      };
      createPlan.mutate(body, {
        onSuccess: (created) => {
          closeModal();
          showToast(
            `Created custom tier "${created.name}" (${formatMoney(created.monthlyPriceMinor, created.currency)}/mo)`,
            "success"
          );
        },
        onError,
      });
    } else if (existingPlan) {
      const body: UpdateSubscriptionPlanRequest = {
        ...shared,
        ...(canEditName ? { name: trimmedName, key: trimmedName } : {}),
        ...(isCustomTier
          ? {
              auditRetention: auditRetention.trim() || "1 Year",
              supportSla: supportSla.trim() || "4h Priority",
            }
          : {}),
      };
      updatePlan.mutate(
        { planId: existingPlan.id, body },
        {
          onSuccess: (updated) => {
            closeModal();
            showToast(
              `Updated "${updated.name}"${updated.isPopular ? " as Best Choice" : ""} (${formatMoney(updated.monthlyPriceMinor, updated.currency)}/mo)`,
              "success"
            );
          },
          onError,
        }
      );
    }
  }

  return (
    <>
      <div
        className={`modal-body ${styles.editorBody}`}
        id="modal-body"
        style={{ "--local-plan-accent": effectiveColor }}
      >
        <form id="plan-editor-form" className={styles.editorForm} onSubmit={handleSave}>
          {formError ? (
            <Alert
              variant="danger"
              title={isCreate ? "Couldn't create this tier" : "Couldn't save changes"}
              description={formError}
              className={styles.formAlert}
            />
          ) : null}

          <PlanEditorTopBar
            name={name}
            isPopular={isPopular}
            accentColor={accentColor}
            effectiveColor={effectiveColor}
            onToggleBestChoice={handleToggleBestChoice}
            onSelectAccentColor={setAccentColor}
          />

          <PlanEditorIdentityCard
            canEditName={canEditName}
            isCustomTier={isCustomTier}
            name={name}
            badge={badge}
            tagline={tagline}
            currency={currency}
            monthlyPrice={monthlyPrice}
            annualPrice={annualPrice}
            savingsPct={savingsPct}
            offices={offices}
            staff={staff}
            storageGB={storageGB}
            invoicesPerMonth={invoicesPerMonth}
            auditRetention={auditRetention}
            supportSla={supportSla}
            fieldErrors={fieldErrors}
            currencyOptions={currencyOptions}
            fieldId={fieldId}
            onNameChange={setName}
            onBadgeChange={setBadge}
            onTaglineChange={setTagline}
            onCurrencyChange={setCurrency}
            onMonthlyPriceChange={setMonthlyPrice}
            onAnnualPriceChange={setAnnualPrice}
            onOfficesChange={setOffices}
            onStaffChange={setStaff}
            onStorageGBChange={setStorageGB}
            onInvoicesPerMonthChange={setInvoicesPerMonth}
            onAuditRetentionChange={setAuditRetention}
            onSupportSlaChange={setSupportSla}
          />

          <PlanEditorEntitlementsSection
            entitlements={entitlements}
            isCustomTier={isCustomTier}
            newFeatureName={newFeatureName}
            error={fieldErrors.entitlements}
            errorId={errorId("entitlements")}
            onNewFeatureNameChange={setNewFeatureName}
            onAddFeature={handleAddFeature}
            onEnableAll={() => setEntitlements((prev) => prev.map((ent) => ({ ...ent, included: true })))}
            onClearAll={() => setEntitlements((prev) => prev.map((ent) => ({ ...ent, included: false })))}
            onToggleEntitlement={(idx, checked) =>
              setEntitlements((prev) =>
                prev.map((ent, i) => (i === idx ? { ...ent, included: checked } : ent))
              )
            }
            onRemoveEntitlement={(idx) =>
              setEntitlements((prev) => prev.filter((_, i) => i !== idx))
            }
          />
        </form>
      </div>

      <PlanEditorFooter
        isCreate={isCreate}
        existingPlan={existingPlan}
        effectiveColor={effectiveColor}
        saving={saving}
        onRequestDelete={onRequestDelete}
        onCancel={onCancel}
        onSave={() => handleSave()}
      />
    </>
  );
}
