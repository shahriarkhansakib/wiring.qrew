"use client";

import React, { useId, useMemo, useState } from "react";
import {
  isApiError,
  useCreatePlan,
  useDeletePlan,
  useSubscriptionPlans,
  useUpdatePlan,
  type ApiError,
} from "@/api";
import {
  CURRENCY_CODES,
  SUBSCRIPTION_PLAN_ERROR_CODES,
  type CreateSubscriptionPlanRequest,
  type PlanEntitlementDto,
  type SubscriptionPlanDto,
  type UpdateSubscriptionPlanRequest,
} from "@/contracts";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Input, Select } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import { currencyName, formatMoney, minorToInputValue, parseMajorInput } from "@/lib/money";
import { PLAN_PAGE } from "./plans-query";

type PlanEntitlement = PlanEntitlementDto;

/** New plans start in the currency the built-in catalog uses. */
const DEFAULT_CURRENCY = "USD";

/** Form fields that can show an error. */
type PlanFormField =
  | "name"
  | "badge"
  | "tagline"
  | "accentColor"
  | "currency"
  | "monthlyPrice"
  | "annualPrice"
  | "offices"
  | "staff"
  | "storageGB"
  | "invoicesPerMonth"
  | "auditRetention"
  | "supportSla"
  | "entitlements";

type FieldErrors = Partial<Record<PlanFormField, string>>;

/** A server `details[].field` (`monthlyPriceMinor`, `quotas.staff`, ...) → the form field showing it. */
export function planFormFieldFor(field: string | undefined): PlanFormField | null {
  if (!field) return null;
  if (field === "key" || field === "name") return "name";
  if (field === "monthlyPriceMinor") return "monthlyPrice";
  if (field === "annualPriceMinor") return "annualPrice";
  if (field.startsWith("entitlements")) return "entitlements";
  const quota = /^quotas\.(offices|staff|storageGB|invoicesPerMonth)$/.exec(field);
  if (quota) return quota[1] as PlanFormField;
  const direct: PlanFormField[] = ["badge", "tagline", "accentColor", "currency", "auditRetention", "supportSla"];
  return (direct as string[]).includes(field) ? (field as PlanFormField) : null;
}

/** Splits an API error into inline field errors and one form-level message. */
function describeSaveError(error: ApiError | Error): { fields: FieldErrors; form: string | null } {
  if (!isApiError(error)) return { fields: {}, form: error.message };
  if (error.isForbidden) {
    return { fields: {}, form: "You don't have permission to change plans (platform:plans:manage)." };
  }
  const fields: FieldErrors = {};
  let unmapped = false;
  for (const detail of error.details) {
    const field = planFormFieldFor(detail.field);
    if (field && !fields[field]) fields[field] = detail.message;
    if (!field) unmapped = true;
  }
  const hasFields = Object.keys(fields).length > 0;
  return { fields, form: error.status === 409 || unmapped || !hasFields ? error.message : null };
}

function parseQuota(value: string): number | null {
  return /^\d+$/.test(value.trim()) && Number(value) >= 1 ? Number(value) : null;
}

const COLOR_PRESETS = [
  { label: "Ocean Blue", hex: "#2563EB" },
  { label: "Maritime Teal", hex: "#0D9488" },
  { label: "Royal Violet", hex: "#7C3AED" },
  { label: "Emerald", hex: "#16A34A" },
  { label: "Amber Orange", hex: "#EA580C" },
  { label: "Crimson Rose", hex: "#E11D48" },
  { label: "Executive Slate", hex: "#475569" },
] as const;

function getBaselineEntitlements(plans: SubscriptionPlanDto[]): PlanEntitlement[] {
  const starter = plans.find((p) => p.key === "Starter") || plans[0];
  if (starter && starter.entitlements.length > 0) {
    return starter.entitlements.map((e, idx) => ({
      name: e.name,
      included: idx < 6,
    }));
  }
  return [
    { name: "Advanced Dynamic Formula Invoicing", included: true },
    { name: "Multi-Currency & Real-Time FX Conversion", included: true },
    { name: "Custom RBAC Role Matrix Builder", included: true },
    { name: "REST API & Webhooks Access", included: false },
    { name: "Custom Domain & Tenant White-labeling", included: false },
    { name: "Dedicated Account Manager & 99.99% SLA", included: false },
  ];
}

export function PlanEditorModalContent({
  existingPlan,
  onCancel,
  onRequestDelete,
}: {
  existingPlan: SubscriptionPlanDto | null;
  onCancel: () => void;
  onRequestDelete?: (plan: SubscriptionPlanDto) => void;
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
  const canEditName = true;
  const isCustomTier = true;
  const canDeleteTier = (plansQuery.data?.items.length ?? 0) > 1;

  const [name, setName] = useState(existingPlan?.name || "");
  const [tagline, setTagline] = useState(existingPlan?.tagline || "");
  const [currency, setCurrency] = useState(existingPlan?.currency ?? DEFAULT_CURRENCY);
  const [monthlyPrice, setMonthlyPrice] = useState(
    existingPlan ? minorToInputValue(existingPlan.monthlyPriceMinor, existingPlan.currency) : "249"
  );
  const [annualPrice, setAnnualPrice] = useState(
    existingPlan ? minorToInputValue(existingPlan.annualPriceMinor, existingPlan.currency) : "199"
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [badge, setBadge] = useState(existingPlan ? existingPlan.badge || "" : "");
  const [accentColor, setAccentColor] = useState(
    (existingPlan?.accentColor || (isCreate ? "#2563EB" : "")).toUpperCase()
  );
  const [isPopular, setIsPopular] = useState(Boolean(existingPlan?.isPopular));
  const [offices, setOffices] = useState(String(existingPlan?.quotas.offices ?? 10));
  const [staff, setStaff] = useState(String(existingPlan?.quotas.staff ?? 50));
  const [storageGB, setStorageGB] = useState(String(existingPlan?.quotas.storageGB ?? 250));
  const [invoicesPerMonth, setInvoicesPerMonth] = useState(
    String(existingPlan?.quotas.invoicesPerMonth ?? 2500)
  );
  const [auditRetention, setAuditRetention] = useState(existingPlan?.auditRetention || "1 Year");
  const [supportSla, setSupportSla] = useState(existingPlan?.supportSla || "4h Priority");
  const [entitlements, setEntitlements] = useState<PlanEntitlement[]>(() => {
    if (existingPlan) {
      return existingPlan.entitlements.map((e) => ({ name: e.name, included: Boolean(e.included) }));
    }
    return getBaselineEntitlements(plansQuery.data?.items ?? []);
  });

  const effectiveColor = accentColor || (isPopular ? "#0D9488" : "#2563EB");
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
  const includedCount = entitlements.filter((e) => e.included).length;

  const handleToggleBestChoice = (next: boolean) => {
    setIsPopular(next);
    if (next && (!badge.trim() || badge.trim() === "Custom Tier")) {
      setBadge("Best Choice");
    }
  };

  const handleToggleEntitlement = (idx: number, checked: boolean) => {
    setEntitlements((prev) => prev.map((e, i) => (i === idx ? { ...e, included: checked } : e)));
  };

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (saving) return;
    const trimmedName = name.trim();

    // Client checks only catch what can't be sent; the server's 400 details cover the rest.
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
  };

  return (
    <>
      <div
        className="modal-body plan-editor-body"
        id="modal-body"
        style={{ "--local-plan-accent": effectiveColor } as React.CSSProperties}
      >
        <form id="plan-editor-form" className="plan-editor-form" onSubmit={handleSave}>
          {formError ? (
            <Alert
              variant="danger"
              title={isCreate ? "Couldn't create this tier" : "Couldn't save changes"}
              description={formError}
              className="plan-form-alert"
            />
          ) : null}

          {/* Top Bar: Tier Pill + Spotlight + Accent Color */}
          <div className="plan-editor-top-bar">
            <div className="plan-editor-top-left">
              <span className="plan-editor-tier-pill">
                {isPopular ? `★ ${name.trim() || "Untitled Tier"}` : name.trim() || "Untitled Tier"}
              </span>
              <label
                className="plan-editor-spotlight"
                title="Highlights this plan with the top spotlight badge across cards and moves Best Choice off any other tier."
              >
                <input
                  type="checkbox"
                  className="plan-editor-spotlight-input"
                  checked={isPopular}
                  onChange={(e) => handleToggleBestChoice(e.target.checked)}
                />
                <span aria-hidden="true" className={`plan-editor-switch${isPopular ? " is-on" : ""}`}>
                  <span className="plan-editor-switch-thumb" />
                </span>
                <span>Best Choice ★</span>
              </label>
            </div>

            <div className="plan-editor-colors">
              {COLOR_PRESETS.map((preset) => {
                const isSelected = accentColor === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    title={`${preset.label} (${preset.hex})`}
                    aria-label={`${preset.label} (${preset.hex})`}
                    aria-pressed={isSelected}
                    className={`plan-editor-swatch${isSelected ? " is-selected" : ""}`}
                    style={{ "--local-swatch-color": preset.hex } as React.CSSProperties}
                    onClick={() => setAccentColor(preset.hex)}
                  >
                    {isSelected ? <QrewIcon name="check" /> : null}
                  </button>
                );
              })}

              <label className="plan-editor-custom-color" title="Pick any custom hex color">
                <input
                  type="color"
                  className="plan-editor-color-input"
                  value={effectiveColor}
                  onChange={(e) => setAccentColor(e.target.value.toUpperCase())}
                />
                <span>Custom</span>
              </label>

              <button
                type="button"
                className={`btn btn-ghost plan-editor-default-btn${accentColor ? "" : " is-muted"}`}
                onClick={() => setAccentColor("")}
              >
                Default
              </button>
            </div>
          </div>

          {/* Card: Identity, Pricing & Quotas */}
          <div className="plan-editor-card">
            <div className={`plan-editor-identity-grid${canEditName ? " has-name" : ""}`}>
            {canEditName ? (
              <div>
                <label htmlFor={fieldId("name")} className="plan-editor-field-label">
                  Tier Name <span className="plan-editor-req">*</span>
                </label>
                <input
                  id={fieldId("name")}
                  aria-describedby={fieldErrors.name ? errorId("name") : undefined}
                  type="text"
                  className="form-input plan-editor-input"
                  value={name}
                  aria-invalid={fieldErrors.name ? true : undefined}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Maritime VIP"
                  required
                />
                {fieldErrors.name ? (
                  <span id={errorId("name")} className="plan-field-error" role="alert">
                    {fieldErrors.name}
                  </span>
                ) : null}
              </div>
            ) : null}

            <div>
              <label htmlFor={fieldId("badge")} className="plan-editor-field-label">
                Badge Text (optional)
              </label>
              <input
                id={fieldId("badge")}
                aria-describedby={fieldErrors.badge ? errorId("badge") : undefined}
                type="text"
                className="form-input plan-editor-input"
                value={badge}
                aria-invalid={fieldErrors.badge ? true : undefined}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="e.g. Best Choice, Best Value"
              />
              {fieldErrors.badge ? (
                <span id={errorId("badge")} className="plan-field-error" role="alert">
                  {fieldErrors.badge}
                </span>
              ) : null}
            </div>

            <div>
              <label htmlFor={fieldId("tagline")} className="plan-editor-field-label">
                Description &amp; Target Audience
              </label>
              <input
                id={fieldId("tagline")}
                aria-describedby={fieldErrors.tagline ? errorId("tagline") : undefined}
                type="text"
                className="form-input plan-editor-input"
                value={tagline}
                aria-invalid={fieldErrors.tagline ? true : undefined}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Tailored for high-volume port operators."
              />
              {fieldErrors.tagline ? (
                <span id={errorId("tagline")} className="plan-field-error" role="alert">
                  {fieldErrors.tagline}
                </span>
              ) : null}
            </div>
          </div>

          {/* Pricing */}
          <div className="plan-price-grid">
            <Select
              label="Currency"
              required
              value={currency}
              options={currencyOptions}
              onChange={(event) => setCurrency(event.target.value)}
              error={fieldErrors.currency}
            />
            <Input
              label="Monthly rate"
              required
              inputMode="decimal"
              autoComplete="off"
              value={monthlyPrice}
              onChange={(event) => setMonthlyPrice(event.target.value)}
              rightSlot={currency}
              error={fieldErrors.monthlyPrice}
            />
            <Input
              label={savingsPct !== null ? `Annual rate/mo (-${savingsPct}%)` : "Annual rate/mo"}
              required
              inputMode="decimal"
              autoComplete="off"
              value={annualPrice}
              onChange={(event) => setAnnualPrice(event.target.value)}
              rightSlot={currency}
              error={fieldErrors.annualPrice}
            />
          </div>

          {/* Quotas & Custom SLA */}
          <div className={`plan-editor-quotas-grid${isCustomTier ? " has-sla" : ""}`}>
            <div>
              <label htmlFor={fieldId("offices")} className="plan-editor-field-label">
                Max Offices
              </label>
              <input
                id={fieldId("offices")}
                aria-describedby={fieldErrors.offices ? errorId("offices") : undefined}
                type="number"
                className="form-input plan-editor-input"
                value={offices}
                aria-invalid={fieldErrors.offices ? true : undefined}
                onChange={(e) => setOffices(e.target.value)}
                min={1}
                max={999}
              />
              {fieldErrors.offices ? (
                <span id={errorId("offices")} className="plan-field-error" role="alert">
                  {fieldErrors.offices}
                </span>
              ) : null}
            </div>
            <div>
              <label htmlFor={fieldId("staff")} className="plan-editor-field-label">
                Max Staff
              </label>
              <input
                id={fieldId("staff")}
                aria-describedby={fieldErrors.staff ? errorId("staff") : undefined}
                type="number"
                className="form-input plan-editor-input"
                value={staff}
                aria-invalid={fieldErrors.staff ? true : undefined}
                onChange={(e) => setStaff(e.target.value)}
                min={1}
                max={9999}
              />
              {fieldErrors.staff ? (
                <span id={errorId("staff")} className="plan-field-error" role="alert">
                  {fieldErrors.staff}
                </span>
              ) : null}
            </div>
            <div>
              <label htmlFor={fieldId("storageGB")} className="plan-editor-field-label">
                Storage (GB)
              </label>
              <input
                id={fieldId("storageGB")}
                aria-describedby={fieldErrors.storageGB ? errorId("storageGB") : undefined}
                type="number"
                className="form-input plan-editor-input"
                value={storageGB}
                aria-invalid={fieldErrors.storageGB ? true : undefined}
                onChange={(e) => setStorageGB(e.target.value)}
                min={1}
                max={10000}
              />
              {fieldErrors.storageGB ? (
                <span id={errorId("storageGB")} className="plan-field-error" role="alert">
                  {fieldErrors.storageGB}
                </span>
              ) : null}
            </div>
            <div>
              <label htmlFor={fieldId("invoicesPerMonth")} className="plan-editor-field-label">
                Invoices / mo
              </label>
              <input
                id={fieldId("invoicesPerMonth")}
                aria-describedby={fieldErrors.invoicesPerMonth ? errorId("invoicesPerMonth") : undefined}
                type="number"
                className="form-input plan-editor-input"
                value={invoicesPerMonth}
                aria-invalid={fieldErrors.invoicesPerMonth ? true : undefined}
                onChange={(e) => setInvoicesPerMonth(e.target.value)}
                min={1}
                max={99999}
              />
              {fieldErrors.invoicesPerMonth ? (
                <span id={errorId("invoicesPerMonth")} className="plan-field-error" role="alert">
                  {fieldErrors.invoicesPerMonth}
                </span>
              ) : null}
            </div>
            {isCustomTier ? (
              <>
                <div>
                  <label htmlFor={fieldId("auditRetention")} className="plan-editor-field-label">
                    Audit Retention
                  </label>
                  <input
                    id={fieldId("auditRetention")}
                    aria-describedby={fieldErrors.auditRetention ? errorId("auditRetention") : undefined}
                    type="text"
                    className="form-input plan-editor-input"
                    value={auditRetention}
                    aria-invalid={fieldErrors.auditRetention ? true : undefined}
                    onChange={(e) => setAuditRetention(e.target.value)}
                    placeholder="e.g. 1 Year"
                  />
                  {fieldErrors.auditRetention ? (
                    <span id={errorId("auditRetention")} className="plan-field-error" role="alert">
                      {fieldErrors.auditRetention}
                    </span>
                  ) : null}
                </div>
                <div>
                  <label htmlFor={fieldId("supportSla")} className="plan-editor-field-label">
                    Support SLA
                  </label>
                  <input
                    id={fieldId("supportSla")}
                    aria-describedby={fieldErrors.supportSla ? errorId("supportSla") : undefined}
                    type="text"
                    className="form-input plan-editor-input"
                    value={supportSla}
                    aria-invalid={fieldErrors.supportSla ? true : undefined}
                    onChange={(e) => setSupportSla(e.target.value)}
                    placeholder="e.g. 2h Expedited"
                  />
                  {fieldErrors.supportSla ? (
                    <span id={errorId("supportSla")} className="plan-field-error" role="alert">
                      {fieldErrors.supportSla}
                    </span>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
          </div>

          {/* Feature Entitlements (Hardcoded Capabilities, No Inner Scroll) */}
          <div className="plan-editor-entitlements">
            <div className="plan-editor-entitlements-head">
              <div className="plan-editor-entitlements-title-wrap">
                <span className="plan-editor-entitlements-title">Feature Entitlements</span>
                <span className="plan-editor-entitlements-count">
                  {includedCount}/{entitlements.length}
                </span>
              </div>
              <div className="plan-editor-entitlements-title-wrap">
                <button
                  type="button"
                  className="btn btn-ghost plan-editor-mini-btn"
                  onClick={() => setEntitlements((prev) => prev.map((e) => ({ ...e, included: true })))}
                >
                  Enable All
                </button>
                <button
                  type="button"
                  className="btn btn-ghost plan-editor-mini-btn"
                  onClick={() => setEntitlements((prev) => prev.map((e) => ({ ...e, included: false })))}
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="plan-editor-entitlements-grid">
              {entitlements.map((ent, idx) => (
                <div
                  key={`${ent.name}-${idx}`}
                  className={`plan-editor-feature-row${ent.included ? " is-on" : ""}`}
                >
                  <label className="plan-editor-feature-label" title={ent.name}>
                    <span className="plan-editor-feature-name">{ent.name}</span>
                    <input
                      type="checkbox"
                      role="switch"
                      className="plan-editor-spotlight-input"
                      checked={ent.included}
                      onChange={(e) => handleToggleEntitlement(idx, e.target.checked)}
                    />
                    <span
                      aria-hidden="true"
                      className={`plan-editor-switch${ent.included ? " is-on" : ""}`}
                    >
                      <span className="plan-editor-switch-thumb" />
                    </span>
                  </label>
                </div>
              ))}
            </div>

            {fieldErrors.entitlements ? (
              <span id={errorId("entitlements")} className="plan-field-error" role="alert">
                {fieldErrors.entitlements}
              </span>
            ) : null}
          </div>
        </form>
      </div>

      <div
        className="modal-footer"
        style={{ "--local-plan-accent": effectiveColor } as React.CSSProperties}
      >
        <div className="plan-editor-footer">
          <div>
            {!isCreate && existingPlan && onRequestDelete ? (
              <button
                type="button"
                className="btn btn-ghost plan-editor-delete-btn"
                disabled={!canDeleteTier}
                title={
                  canDeleteTier
                    ? `Delete ${existingPlan.name}`
                    : "At least one subscription tier must remain."
                }
                onClick={() => {
                  if (canDeleteTier) onRequestDelete(existingPlan);
                }}
              >
                <QrewIcon name="trash" />
                <span>Delete Tier</span>
              </button>
            ) : null}
          </div>
          <div className="plan-editor-footer-actions">
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary plan-editor-save-btn"
              onClick={() => handleSave()}
              disabled={saving}
              aria-busy={saving || undefined}
            >
              <QrewIcon name="check" />
              <span>{saving ? "Saving…" : isCreate ? "Create Custom Tier" : "Save Changes"}</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

export function DeletePlanModalContent({
  plan,
  onCancel,
}: {
  plan: SubscriptionPlanDto;
  onCancel: () => void;
}) {
  const plansQuery = useSubscriptionPlans(PLAN_PAGE);
  const deletePlan = useDeletePlan();
  const { showToast, closeModal } = useUiFeedback();

  // The list is refreshed after every write, so prefer its copy of this plan.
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

  const handleConfirmDelete = () => {
    if (deletePlan.isPending) return;
    setDeleteError(null);
    deletePlan.mutate(
      { planId: plan.id, reassignTo: needsReassign && fallbackId ? fallbackId : undefined },
      {
        onSuccess: () => {
          closeModal();
          showToast(
            needsReassign && fallbackPlan
              ? `Removed "${plan.name}" and moved its tenants to ${fallbackPlan.name}`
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
            // Tenants joined the plan since the modal opened: ask where they go.
            setInUseMessage(error.details[0]?.message ?? error.message);
            return;
          }
          setDeleteError(
            isApiError(error) && error.isForbidden
              ? "You don't have permission to delete plans (platform:plans:manage)."
              : isApiError(error) && error.details[0]?.message
                ? `${error.details[0].message}. Choose another plan and try again.`
                : error.message
          );
          void plansQuery.refetch();
        },
      }
    );
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
            <div style={{ color: "var(--status-danger)", flexShrink: 0, marginTop: "2px" }}>
              <QrewIcon name="alert" />
            </div>
            <div style={{ fontSize: "13.5px", color: "var(--text-primary)", lineHeight: 1.5 }}>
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
              title="Tenants still use this tier"
              description={`${inUseMessage}. Choose where they move, then remove it again.`}
            />
          ) : null}

          {needsReassign && remainingPlans.length > 0 ? (
            <div
              style={{
                background: "var(--bg-subtle)",
                border: "1px solid var(--border-default)",
                borderRadius: "var(--radius-sm)",
                padding: "12px 14px",
              }}
            >
              <div
                style={{
                  fontSize: "12.5px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  marginBottom: "6px",
                }}
              >
                {enrolledCount > 0
                  ? `${enrolledCount} ${enrolledCount === 1 ? "tenant is" : "tenants are"} currently assigned to this tier`
                  : "Tenants are currently assigned to this tier"}
              </div>
              <Select
                label={`Reassign affected tenant${enrolledCount === 1 ? "" : "s"} to`}
                value={fallbackId}
                onChange={(event) => setFallbackChoice(event.target.value)}
                options={remainingPlans.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${formatMoney(p.monthlyPriceMinor, p.currency)}/mo)`,
                }))}
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="modal-footer">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: "10px",
            width: "100%",
          }}
        >
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleConfirmDelete}
            disabled={deletePlan.isPending || plansQuery.isPending}
            aria-busy={deletePlan.isPending || undefined}
          >
            <QrewIcon name="trash" />
            <span>{deletePlan.isPending ? "Removing…" : "Remove Custom Tier"}</span>
          </button>
        </div>
      </div>
    </>
  );
}
