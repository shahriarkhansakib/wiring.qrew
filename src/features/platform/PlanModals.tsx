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
  const canEditName = isCreate || Boolean(existingPlan?.isCustom);
  const isCustomTier = isCreate || Boolean(existingPlan?.isCustom);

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
  const [newFeatureName, setNewFeatureName] = useState("");

  const effectiveColor = accentColor || (isPopular ? "#0D9488" : "#2563EB");
  const hasCustomColor = Boolean(accentColor);
  const monthlyParsed = parseMajorInput(monthlyPrice, currency);
  const annualParsed = parseMajorInput(annualPrice, currency);
  const monthlyMinor = monthlyParsed.ok ? monthlyParsed.minor : null;
  const annualMinor = annualParsed.ok ? annualParsed.minor : null;
  const monthlyPreview = monthlyMinor === null ? "—" : formatMoney(monthlyMinor, currency);
  const annualPreview = annualMinor === null ? "—" : formatMoney(annualMinor, currency);
  const savingsPct =
    monthlyMinor !== null && annualMinor !== null && monthlyMinor > 0 && annualMinor < monthlyMinor
      ? Math.round(((monthlyMinor - annualMinor) * 100) / monthlyMinor)
      : null;
  const currencyOptions = useMemo(
    () => CURRENCY_CODES.map((code) => ({ value: code, label: `${code} — ${currencyName(code)}` })),
    []
  );
  const includedCount = entitlements.filter((e) => e.included).length;
  const previewPill = isPopular ? `★ ${badge.trim() || "Best Choice"}` : badge.trim();

  const handleToggleBestChoice = (next: boolean) => {
    setIsPopular(next);
    if (next && (!badge.trim() || badge.trim() === "Custom Tier")) {
      setBadge("Best Choice");
    }
  };

  const handleToggleEntitlement = (idx: number, checked: boolean) => {
    setEntitlements((prev) => prev.map((e, i) => (i === idx ? { ...e, included: checked } : e)));
  };

  const handleRemoveEntitlement = (idx: number) => {
    setEntitlements((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddFeature = () => {
    const val = newFeatureName.trim();
    if (!val) return;
    if (entitlements.some((e) => e.name.toLowerCase() === val.toLowerCase())) {
      showToast("That feature is already in the list", "warning");
      return;
    }
    setEntitlements((prev) => [...prev, { name: val, included: true }]);
    setNewFeatureName("");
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
      <div className="modal-body" id="modal-body">
        <form
          id="plan-editor-form"
          onSubmit={handleSave}
          style={{ display: "flex", flexDirection: "column", gap: "16px", width: "100%", boxSizing: "border-box" }}
        >
          {formError ? (
            <Alert
              variant="danger"
              title={isCreate ? "Couldn't create this tier" : "Couldn't save changes"}
              description={formError}
              className="plan-form-alert"
            />
          ) : null}

          {/* Live Preview Banner */}
          <div
            style={{
              borderRadius: "12px",
              border: `1.5px solid ${hasCustomColor || isPopular ? effectiveColor : "var(--border-default)"}`,
              borderTopWidth: hasCustomColor || isPopular ? "4px" : "1.5px",
              background: "var(--bg-surface)",
              padding: "16px 18px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
              boxShadow: isPopular ? `0 6px 20px ${effectiveColor}24` : "var(--shadow-xs)",
              transition: "border-color 0.2s ease, box-shadow 0.2s ease",
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "5px" }}>
                <span
                  style={{
                    fontSize: "10.5px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--text-muted)",
                  }}
                >
                  {isCustomTier ? "Custom Tier" : "Core Plan"}
                </span>
                {previewPill ? (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "2px 9px",
                      borderRadius: "999px",
                      fontSize: "10.5px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      background: isPopular
                        ? effectiveColor
                        : hasCustomColor
                        ? `${effectiveColor}18`
                        : "var(--bg-subtle)",
                      color: isPopular
                        ? "#ffffff"
                        : hasCustomColor
                        ? effectiveColor
                        : "var(--text-secondary)",
                    }}
                  >
                    {previewPill}
                  </span>
                ) : null}
                {!isCreate && existingPlan ? (
                  <span
                    style={{
                      fontSize: "11px",
                      color: "var(--text-muted)",
                      fontFamily: "var(--font-mono, monospace)",
                    }}
                  >
                    ID: {existingPlan.id}
                  </span>
                ) : null}
              </div>
              <div
                style={{
                  fontSize: "18px",
                  fontWeight: 800,
                  color: "var(--text-primary)",
                  lineHeight: 1.25,
                }}
              >
                {name.trim() || "Untitled Tier"}
              </div>
              <div
                style={{
                  fontSize: "12.5px",
                  color: "var(--text-muted)",
                  marginTop: "3px",
                  lineHeight: 1.4,
                }}
              >
                {tagline.trim() || "Configure target audience, quotas, and pricing below."}
              </div>
            </div>

            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "flex-end", gap: "2px" }}>
                <span
                  style={{
                    fontSize: "24px",
                    fontWeight: 800,
                    letterSpacing: "-0.02em",
                    color: hasCustomColor ? effectiveColor : "var(--text-primary)",
                  }}
                >
                  {monthlyPreview}
                </span>
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>/mo</span>
              </div>
              <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "2px" }}>
                {annualPreview}/mo billed annually
              </div>
            </div>
          </div>

          {/* Section 1: Spotlight ("Best Choice") & Tier Color */}
          <div
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-default)",
              borderRadius: "10px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-secondary)",
                }}
              >
                Spotlight &amp; Appearance
              </div>
              <span
                style={{
                  fontSize: "11.5px",
                  fontWeight: 600,
                  color: accentColor || "var(--text-muted)",
                }}
              >
                {accentColor ? `Accent ${accentColor}` : "Theme Default"}
              </span>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "14px",
                padding: "12px 14px",
                borderRadius: "8px",
                background: isPopular ? `${effectiveColor}0D` : "var(--bg-surface)",
                border: `1.5px solid ${isPopular ? effectiveColor : "var(--border-default)"}`,
                cursor: "pointer",
                userSelect: "none",
                transition: "border-color 0.18s ease, background-color 0.18s ease",
              }}
            >
              <input
                type="checkbox"
                checked={isPopular}
                onChange={(e) => handleToggleBestChoice(e.target.checked)}
                style={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontSize: "13.5px",
                    fontWeight: 700,
                    color: "var(--text-primary)",
                  }}
                >
                  <span>Set as &ldquo;Best Choice&rdquo; Tier</span>
                  <span
                    style={{
                      fontSize: "10.5px",
                      fontWeight: 700,
                      padding: "2px 7px",
                      borderRadius: "999px",
                      background: "rgba(13,148,136,0.12)",
                      color: "#0f766e",
                    }}
                  >
                    ★ Spotlight
                  </span>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "3px", lineHeight: 1.4 }}>
                  Highlights this plan with the top spotlight badge across cards. Enabling it automatically moves Best Choice off any other tier.
                </div>
              </div>
              <span
                aria-hidden="true"
                style={{
                  position: "relative",
                  width: "42px",
                  height: "24px",
                  borderRadius: "999px",
                  background: isPopular ? effectiveColor : "#cbd5e1",
                  transition: "background-color 0.18s ease",
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: "3px",
                    left: "3px",
                    width: "18px",
                    height: "18px",
                    borderRadius: "50%",
                    background: "#ffffff",
                    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.22)",
                    transform: isPopular ? "translateX(18px)" : "translateX(0)",
                    transition: "transform 0.18s ease",
                  }}
                />
              </span>
            </label>

            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              {COLOR_PRESETS.map((preset) => {
                const isSelected = accentColor === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    title={`${preset.label} (${preset.hex})`}
                    aria-label={`${preset.label} (${preset.hex})`}
                    onClick={() => setAccentColor(preset.hex)}
                    style={{
                      width: "28px",
                      height: "28px",
                      borderRadius: "50%",
                      border: "2px solid transparent",
                      background: preset.hex,
                      cursor: "pointer",
                      padding: 0,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow: isSelected ? `0 0 0 2px #ffffff, 0 0 0 4px ${preset.hex}` : "none",
                      transform: isSelected ? "scale(1.06)" : "scale(1)",
                      transition: "transform 0.15s ease, box-shadow 0.15s ease",
                    }}
                  >
                    {isSelected ? (
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : null}
                  </button>
                );
              })}

              <label
                title="Pick any custom hex color"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  height: "30px",
                  padding: "0 10px 0 6px",
                  borderRadius: "999px",
                  border: "1px solid var(--border-default)",
                  background: "var(--bg-surface)",
                  fontSize: "11.5px",
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  cursor: "pointer",
                }}
              >
                <input
                  type="color"
                  value={effectiveColor}
                  onChange={(e) => setAccentColor(e.target.value.toUpperCase())}
                  style={{
                    width: "20px",
                    height: "20px",
                    padding: 0,
                    border: "none",
                    borderRadius: "50%",
                    background: "transparent",
                    cursor: "pointer",
                  }}
                />
                <span>Custom Color</span>
              </label>

              <button
                type="button"
                className="btn btn-ghost"
                style={{
                  height: "28px",
                  fontSize: "11.5px",
                  padding: "0 10px",
                  opacity: accentColor ? 1 : 0.5,
                }}
                onClick={() => setAccentColor("")}
              >
                Use Default
              </button>
            </div>
          </div>

          {/* Section 2: Tier Identity & Commercial Pricing */}
          <div
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-default)",
              borderRadius: "10px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-secondary)",
                }}
              >
                Identity &amp; Pricing
              </div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  padding: "2px 8px",
                  borderRadius: "999px",
                  background: "rgba(22,163,74,0.12)",
                  color: "#15803d",
                }}
              >
                {savingsPct !== null ? `Annual saves ${savingsPct}%` : "Standard billing"}
              </span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: canEditName ? "1.15fr 1fr" : "1fr",
                gap: "12px",
              }}
            >
              {canEditName ? (
                <div>
                  <label
                    htmlFor={fieldId("name")}
                    className="form-label"
                    style={{
                      fontSize: "12px",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      display: "block",
                      marginBottom: "5px",
                    }}
                  >
                    Tier Name <span style={{ color: "var(--status-danger)" }}>*</span>
                  </label>
                  <input
                    id={fieldId("name")}
                    aria-describedby={fieldErrors.name ? errorId("name") : undefined}
                    type="text"
                    className="form-input"
                    value={name}
                    aria-invalid={fieldErrors.name ? true : undefined}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Maritime VIP, Custom Fleet"
                    style={{ width: "100%", boxSizing: "border-box", fontSize: "13.5px", fontWeight: 600 }}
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
                <label
                  htmlFor={fieldId("badge")}
                  className="form-label"
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    display: "block",
                    marginBottom: "5px",
                  }}
                >
                  Badge Text (optional)
                </label>
                <input
                  id={fieldId("badge")}
                  aria-describedby={fieldErrors.badge ? errorId("badge") : undefined}
                  type="text"
                  className="form-input"
                  value={badge}
                  aria-invalid={fieldErrors.badge ? true : undefined}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="e.g. Best Choice, Best Value, Custom Tier"
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px" }}
                />
                {fieldErrors.badge ? (
                  <span id={errorId("badge")} className="plan-field-error" role="alert">
                    {fieldErrors.badge}
                  </span>
                ) : null}
              </div>
            </div>

            <div>
              <label
                htmlFor={fieldId("tagline")}
                className="form-label"
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  display: "block",
                  marginBottom: "5px",
                }}
              >
                Tier Description &amp; Target Audience
              </label>
              <input
                id={fieldId("tagline")}
                aria-describedby={fieldErrors.tagline ? errorId("tagline") : undefined}
                type="text"
                className="form-input"
                value={tagline}
                aria-invalid={fieldErrors.tagline ? true : undefined}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Tailored for high-volume port operators."
                style={{ width: "100%", boxSizing: "border-box", fontSize: "13px" }}
              />
              {fieldErrors.tagline ? (
                <span id={errorId("tagline")} className="plan-field-error" role="alert">
                  {fieldErrors.tagline}
                </span>
              ) : null}
            </div>

            <div className="plan-price-grid">
              <Select
                label="Currency"
                required
                value={currency}
                options={currencyOptions}
                onChange={(event) => setCurrency(event.target.value)}
                error={fieldErrors.currency}
                hint="Both prices are in this currency"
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
                hint="Per month, billed monthly"
              />
              <Input
                label="Annual rate (per month)"
                required
                inputMode="decimal"
                autoComplete="off"
                value={annualPrice}
                onChange={(event) => setAnnualPrice(event.target.value)}
                rightSlot={currency}
                error={fieldErrors.annualPrice}
                hint="Per month, billed once a year"
              />
            </div>
          </div>

          {/* Section 3: Resource Limits & Quotas */}
          <div
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-default)",
              borderRadius: "10px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <div
              style={{
                fontSize: "12px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--text-secondary)",
              }}
            >
              Resource Limits &amp; Quotas
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "10px" }}>
              <div>
                <label
                  htmlFor={fieldId("offices")}
                  className="form-label"
                  style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                >
                  Max Offices
                </label>
                <input
                  id={fieldId("offices")}
                  aria-describedby={fieldErrors.offices ? errorId("offices") : undefined}
                  type="number"
                  className="form-input"
                  value={offices}
                  aria-invalid={fieldErrors.offices ? true : undefined}
                  onChange={(e) => setOffices(e.target.value)}
                  min={1}
                  max={999}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px", fontWeight: 600 }}
                />
                {fieldErrors.offices ? (
                  <span id={errorId("offices")} className="plan-field-error" role="alert">
                    {fieldErrors.offices}
                  </span>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor={fieldId("staff")}
                  className="form-label"
                  style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                >
                  Max Staff
                </label>
                <input
                  id={fieldId("staff")}
                  aria-describedby={fieldErrors.staff ? errorId("staff") : undefined}
                  type="number"
                  className="form-input"
                  value={staff}
                  aria-invalid={fieldErrors.staff ? true : undefined}
                  onChange={(e) => setStaff(e.target.value)}
                  min={1}
                  max={9999}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px", fontWeight: 600 }}
                />
                {fieldErrors.staff ? (
                  <span id={errorId("staff")} className="plan-field-error" role="alert">
                    {fieldErrors.staff}
                  </span>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor={fieldId("storageGB")}
                  className="form-label"
                  style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                >
                  Storage (GB)
                </label>
                <input
                  id={fieldId("storageGB")}
                  aria-describedby={fieldErrors.storageGB ? errorId("storageGB") : undefined}
                  type="number"
                  className="form-input"
                  value={storageGB}
                  aria-invalid={fieldErrors.storageGB ? true : undefined}
                  onChange={(e) => setStorageGB(e.target.value)}
                  min={1}
                  max={10000}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px", fontWeight: 600 }}
                />
                {fieldErrors.storageGB ? (
                  <span id={errorId("storageGB")} className="plan-field-error" role="alert">
                    {fieldErrors.storageGB}
                  </span>
                ) : null}
              </div>
              <div>
                <label
                  htmlFor={fieldId("invoicesPerMonth")}
                  className="form-label"
                  style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                >
                  Invoices / mo
                </label>
                <input
                  id={fieldId("invoicesPerMonth")}
                  aria-describedby={fieldErrors.invoicesPerMonth ? errorId("invoicesPerMonth") : undefined}
                  type="number"
                  className="form-input"
                  value={invoicesPerMonth}
                  aria-invalid={fieldErrors.invoicesPerMonth ? true : undefined}
                  onChange={(e) => setInvoicesPerMonth(e.target.value)}
                  min={1}
                  max={99999}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px", fontWeight: 600 }}
                />
                {fieldErrors.invoicesPerMonth ? (
                  <span id={errorId("invoicesPerMonth")} className="plan-field-error" role="alert">
                    {fieldErrors.invoicesPerMonth}
                  </span>
                ) : null}
              </div>
            </div>

            {isCustomTier ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label
                    htmlFor={fieldId("auditRetention")}
                    className="form-label"
                    style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                  >
                    Audit Trail Retention
                  </label>
                  <input
                    id={fieldId("auditRetention")}
                    aria-describedby={fieldErrors.auditRetention ? errorId("auditRetention") : undefined}
                    type="text"
                    className="form-input"
                    value={auditRetention}
                    aria-invalid={fieldErrors.auditRetention ? true : undefined}
                    onChange={(e) => setAuditRetention(e.target.value)}
                    placeholder="e.g. 1 Year, Unlimited Vault"
                    style={{ width: "100%", boxSizing: "border-box", fontSize: "13px" }}
                  />
                  {fieldErrors.auditRetention ? (
                    <span id={errorId("auditRetention")} className="plan-field-error" role="alert">
                      {fieldErrors.auditRetention}
                    </span>
                  ) : null}
                </div>
                <div>
                  <label
                    htmlFor={fieldId("supportSla")}
                    className="form-label"
                    style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                  >
                    Support Response SLA
                  </label>
                  <input
                    id={fieldId("supportSla")}
                    aria-describedby={fieldErrors.supportSla ? errorId("supportSla") : undefined}
                    type="text"
                    className="form-input"
                    value={supportSla}
                    aria-invalid={fieldErrors.supportSla ? true : undefined}
                    onChange={(e) => setSupportSla(e.target.value)}
                    placeholder="e.g. 2h Expedited, 15m Dedicated TAM"
                    style={{ width: "100%", boxSizing: "border-box", fontSize: "13px" }}
                  />
                  {fieldErrors.supportSla ? (
                    <span id={errorId("supportSla")} className="plan-field-error" role="alert">
                      {fieldErrors.supportSla}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* Section 4: Feature & Capability Entitlements (Pill Switches) */}
          <div
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-default)",
              borderRadius: "10px",
              padding: "16px",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                flexWrap: "wrap",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--text-secondary)",
                  }}
                >
                  Feature Entitlements
                </div>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: "999px",
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  {includedCount} / {entitlements.length} enabled
                </span>
              </div>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ height: "26px", fontSize: "11px", padding: "0 9px" }}
                  onClick={() => setEntitlements((prev) => prev.map((e) => ({ ...e, included: true })))}
                >
                  Enable All
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ height: "26px", fontSize: "11px", padding: "0 9px" }}
                  onClick={() => setEntitlements((prev) => prev.map((e) => ({ ...e, included: false })))}
                >
                  Clear All
                </button>
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "8px 10px",
                maxHeight: "220px",
                overflowY: "auto",
              }}
            >
              {entitlements.map((ent, idx) => (
                <div
                  key={`${ent.name}-${idx}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    padding: "8px 10px",
                    borderRadius: "7px",
                    background: "var(--bg-surface)",
                    border: ent.included
                      ? `1px solid ${effectiveColor}55`
                      : "1px solid var(--border-subtle)",
                    opacity: ent.included ? 1 : 0.84,
                  }}
                >
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      fontSize: "12.5px",
                      color: "var(--text-primary)",
                      cursor: "pointer",
                      flex: 1,
                      userSelect: "none",
                    }}
                  >
                    <span style={{ lineHeight: 1.35, fontWeight: ent.included ? 600 : 400 }}>
                      {ent.name}
                    </span>
                    <span
                      style={{
                        position: "relative",
                        display: "inline-block",
                        width: "36px",
                        height: "20px",
                        borderRadius: "999px",
                        background: ent.included ? effectiveColor : "#cbd5e1",
                        transition: "background-color 0.16s ease",
                        flexShrink: 0,
                      }}
                    >
                      <input
                        type="checkbox"
                        role="switch"
                        checked={ent.included}
                        onChange={(e) => handleToggleEntitlement(idx, e.target.checked)}
                        style={{
                          position: "absolute",
                          opacity: 0,
                          width: 0,
                          height: 0,
                          pointerEvents: "none",
                        }}
                      />
                      <span
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          top: "2px",
                          left: "2px",
                          width: "16px",
                          height: "16px",
                          borderRadius: "50%",
                          background: "#ffffff",
                          boxShadow: "0 1px 2px rgba(0, 0, 0, 0.22)",
                          transform: ent.included ? "translateX(16px)" : "translateX(0)",
                          transition: "transform 0.16s ease",
                        }}
                      />
                    </span>
                  </label>
                  {isCustomTier ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      title="Remove feature line"
                      style={{ padding: "2px 4px", height: "auto", color: "var(--text-muted)", flexShrink: 0 }}
                      onClick={() => handleRemoveEntitlement(idx)}
                    >
                      <QrewIcon name="close" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "8px" }}>
              <input
                type="text"
                className="form-input"
                value={newFeatureName}
                onChange={(e) => setNewFeatureName(e.target.value)}
                aria-label="New feature name"
                aria-describedby={fieldErrors.entitlements ? errorId("entitlements") : undefined}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddFeature();
                  }
                }}
                placeholder="Add custom capability (e.g. Dedicated VPN Tunnel)"
                style={{ flex: 1, fontSize: "12.5px", height: "34px", background: "var(--bg-surface)" }}
              />
              <button
                type="button"
                className="btn btn-secondary"
                style={{ height: "34px", fontSize: "12px", whiteSpace: "nowrap" }}
                onClick={handleAddFeature}
              >
                <QrewIcon name="plus" />
                <span>Add Feature</span>
              </button>
            </div>
            {fieldErrors.entitlements ? (
              <span id={errorId("entitlements")} className="plan-field-error" role="alert">
                {fieldErrors.entitlements}
              </span>
            ) : null}
          </div>
        </form>
      </div>

      <div className="modal-footer">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            width: "100%",
          }}
        >
          <div>
            {!isCreate && existingPlan?.isCustom && onRequestDelete ? (
              <button
                type="button"
                className="btn btn-ghost"
                style={{
                  color: "var(--status-danger)",
                  border: "1px solid rgba(220,38,38,0.25)",
                  fontSize: "12.5px",
                }}
                onClick={() => onRequestDelete(existingPlan)}
              >
                <QrewIcon name="trash" />
                <span>Remove Tier</span>
              </button>
            ) : null}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button type="button" className="btn btn-secondary" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{
                background: effectiveColor,
                borderColor: effectiveColor,
                color: "#ffffff",
              }}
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
