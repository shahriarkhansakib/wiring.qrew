"use client";

import React, { useState } from "react";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui/Icons";
import type { PlanEntitlement, SubscriptionPlan } from "@/lib/types";

const COLOR_PRESETS = [
  { label: "Ocean Blue", hex: "#2563EB" },
  { label: "Maritime Teal", hex: "#0D9488" },
  { label: "Royal Violet", hex: "#7C3AED" },
  { label: "Emerald", hex: "#16A34A" },
  { label: "Amber Orange", hex: "#EA580C" },
  { label: "Crimson Rose", hex: "#E11D48" },
  { label: "Executive Slate", hex: "#475569" },
] as const;

function getBaselineEntitlements(plans: SubscriptionPlan[]): PlanEntitlement[] {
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
  existingPlan: SubscriptionPlan | null;
  onCancel: () => void;
  onRequestDelete?: (plan: SubscriptionPlan) => void;
}) {
  const { store, mutate } = useQrewStore();
  const { showToast, closeModal } = useUiFeedback();
  const isCreate = !existingPlan;
  const canEditName = isCreate || Boolean(existingPlan?.isCustom);
  const isCustomTier = isCreate || Boolean(existingPlan?.isCustom);

  const [name, setName] = useState(existingPlan?.name || "");
  const [tagline, setTagline] = useState(existingPlan?.tagline || "");
  const [monthlyPrice, setMonthlyPrice] = useState(String(existingPlan?.monthlyPrice ?? 249));
  const [annualPrice, setAnnualPrice] = useState(String(existingPlan?.annualPrice ?? 199));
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
    return getBaselineEntitlements(store.getSubscriptionPlans());
  });
  const [newFeatureName, setNewFeatureName] = useState("");

  const effectiveColor = accentColor || (isPopular ? "#0D9488" : "#2563EB");
  const hasCustomColor = Boolean(accentColor);
  const parsedMonthlyPreview = Number.isFinite(parseFloat(monthlyPrice))
    ? Math.max(0, parseFloat(monthlyPrice))
    : 0;
  const parsedAnnualPreview = Number.isFinite(parseFloat(annualPrice))
    ? Math.max(0, parseFloat(annualPrice))
    : 0;
  const savingsPct =
    parsedMonthlyPreview > 0 && parsedAnnualPreview < parsedMonthlyPreview
      ? Math.round(((parsedMonthlyPreview - parsedAnnualPreview) / parsedMonthlyPreview) * 100)
      : null;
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
    const trimmedName = name.trim();
    if (canEditName && !trimmedName) {
      showToast("Please enter a tier name", "danger");
      return;
    }

    const parsedMonthly = parseFloat(monthlyPrice);
    const parsedAnnual = parseFloat(annualPrice);
    const cleanMonthly = Number.isFinite(parsedMonthly) ? Math.max(0, parsedMonthly) : 0;
    const cleanAnnual = Number.isFinite(parsedAnnual) ? Math.max(0, parsedAnnual) : 0;

    const cleanQuotas = {
      offices: Math.max(1, parseInt(offices, 10) || 1),
      staff: Math.max(1, parseInt(staff, 10) || 1),
      storageGB: Math.max(1, parseInt(storageGB, 10) || 1),
      invoicesPerMonth: Math.max(1, parseInt(invoicesPerMonth, 10) || 100),
    };

    try {
      if (isCreate) {
        const created = mutate((s) =>
          s.createSubscriptionPlan({
            name: trimmedName,
            key: trimmedName,
            tagline: tagline.trim(),
            badge: badge.trim(),
            accentColor,
            monthlyPrice: cleanMonthly,
            annualPrice: cleanAnnual,
            isPopular,
            auditRetention: auditRetention.trim() || "1 Year",
            supportSla: supportSla.trim() || "4h Priority",
            quotas: cleanQuotas,
            entitlements,
          })
        );
        closeModal();
        showToast(`Created custom tier "${created.name}" ($${created.monthlyPrice}/mo)`, "success");
      } else if (existingPlan) {
        mutate((s) =>
          s.updateSubscriptionPlan(existingPlan.id, {
            ...(canEditName ? { name: trimmedName, key: trimmedName } : {}),
            tagline: tagline.trim(),
            badge: badge.trim(),
            accentColor,
            monthlyPrice: cleanMonthly,
            annualPrice: cleanAnnual,
            isPopular,
            ...(isCustomTier
              ? {
                  auditRetention: auditRetention.trim() || "1 Year",
                  supportSla: supportSla.trim() || "4h Priority",
                }
              : {}),
            quotas: cleanQuotas,
            entitlements,
          })
        );
        closeModal();
        const displayName = canEditName ? trimmedName : existingPlan.name;
        showToast(
          `Updated "${displayName}"${isPopular ? " as Best Choice" : ""} ($${cleanMonthly}/mo)`,
          "success"
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save subscription tier", "danger");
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
                  ${parsedMonthlyPreview}
                </span>
                <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>/mo</span>
              </div>
              <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "2px" }}>
                ${parsedAnnualPreview}/mo billed annually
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
                    type="text"
                    className="form-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Maritime VIP, Custom Fleet"
                    style={{ width: "100%", boxSizing: "border-box", fontSize: "13.5px", fontWeight: 600 }}
                    required
                  />
                </div>
              ) : null}
              <div>
                <label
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
                  type="text"
                  className="form-input"
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="e.g. Best Choice, Best Value, Custom Tier"
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px" }}
                />
              </div>
            </div>

            <div>
              <label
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
                type="text"
                className="form-input"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Tailored for high-volume port operators."
                style={{ width: "100%", boxSizing: "border-box", fontSize: "13px" }}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div>
                <label
                  className="form-label"
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    display: "block",
                    marginBottom: "5px",
                  }}
                >
                  Monthly Rate (USD) <span style={{ color: "var(--status-danger)" }}>*</span>
                </label>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <span
                    style={{
                      position: "absolute",
                      left: "12px",
                      color: "var(--text-muted)",
                      fontWeight: 600,
                      fontSize: "14px",
                    }}
                  >
                    $
                  </span>
                  <input
                    type="number"
                    className="form-input"
                    value={monthlyPrice}
                    onChange={(e) => setMonthlyPrice(e.target.value)}
                    min={0}
                    max={99999}
                    step={1}
                    style={{
                      paddingLeft: "28px",
                      width: "100%",
                      boxSizing: "border-box",
                      fontSize: "15px",
                      fontWeight: 700,
                    }}
                    required
                  />
                </div>
              </div>

              <div>
                <label
                  className="form-label"
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    display: "block",
                    marginBottom: "5px",
                  }}
                >
                  Annual Rate (USD / mo) <span style={{ color: "var(--status-danger)" }}>*</span>
                </label>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <span
                    style={{
                      position: "absolute",
                      left: "12px",
                      color: "var(--text-muted)",
                      fontWeight: 600,
                      fontSize: "14px",
                    }}
                  >
                    $
                  </span>
                  <input
                    type="number"
                    className="form-input"
                    value={annualPrice}
                    onChange={(e) => setAnnualPrice(e.target.value)}
                    min={0}
                    max={99999}
                    step={1}
                    style={{
                      paddingLeft: "28px",
                      width: "100%",
                      boxSizing: "border-box",
                      fontSize: "15px",
                      fontWeight: 700,
                    }}
                    required
                  />
                </div>
              </div>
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
                  className="form-label"
                  style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                >
                  Max Offices
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={offices}
                  onChange={(e) => setOffices(e.target.value)}
                  min={1}
                  max={999}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px", fontWeight: 600 }}
                />
              </div>
              <div>
                <label
                  className="form-label"
                  style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                >
                  Max Staff
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={staff}
                  onChange={(e) => setStaff(e.target.value)}
                  min={1}
                  max={9999}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px", fontWeight: 600 }}
                />
              </div>
              <div>
                <label
                  className="form-label"
                  style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                >
                  Storage (GB)
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={storageGB}
                  onChange={(e) => setStorageGB(e.target.value)}
                  min={1}
                  max={10000}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px", fontWeight: 600 }}
                />
              </div>
              <div>
                <label
                  className="form-label"
                  style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                >
                  Invoices / mo
                </label>
                <input
                  type="number"
                  className="form-input"
                  value={invoicesPerMonth}
                  onChange={(e) => setInvoicesPerMonth(e.target.value)}
                  min={1}
                  max={99999}
                  style={{ width: "100%", boxSizing: "border-box", fontSize: "13px", fontWeight: 600 }}
                />
              </div>
            </div>

            {isCustomTier ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label
                    className="form-label"
                    style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                  >
                    Audit Trail Retention
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={auditRetention}
                    onChange={(e) => setAuditRetention(e.target.value)}
                    placeholder="e.g. 1 Year, Unlimited Vault"
                    style={{ width: "100%", boxSizing: "border-box", fontSize: "13px" }}
                  />
                </div>
                <div>
                  <label
                    className="form-label"
                    style={{ fontSize: "11.5px", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}
                  >
                    Support Response SLA
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={supportSla}
                    onChange={(e) => setSupportSla(e.target.value)}
                    placeholder="e.g. 2h Expedited, 15m Dedicated TAM"
                    style={{ width: "100%", boxSizing: "border-box", fontSize: "13px" }}
                  />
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
            >
              <QrewIcon name="check" />
              <span>{isCreate ? "Create Custom Tier" : "Save Changes"}</span>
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
  plan: SubscriptionPlan;
  onCancel: () => void;
}) {
  const { store, mutate } = useQrewStore();
  const { showToast, closeModal } = useUiFeedback();

  const allPlans = store.getSubscriptionPlans();
  const remainingPlans = allPlans.filter((p) => p.id !== plan.id);
  const enrolledTenants = store
    .getTenants()
    .filter((t) => (t.plan || "Enterprise").toLowerCase() === plan.key.toLowerCase());
  const defaultFallback =
    (remainingPlans.find((p) => p.key === "Enterprise") || remainingPlans[0])?.key || "Enterprise";

  const [fallbackKey, setFallbackKey] = useState(defaultFallback);

  const handleConfirmDelete = () => {
    try {
      const res = mutate((s) => s.deleteSubscriptionPlan(plan.id, fallbackKey));
      closeModal();
      if (res && res.reassignedCount > 0) {
        showToast(
          `Removed "${plan.name}" and reassigned ${res.reassignedCount} tenant(s) to ${res.fallbackPlanKey}`,
          "success"
        );
      } else {
        showToast(`Removed custom tier "${plan.name}"`, "success");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not remove tier", "danger");
    }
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
              Are you sure you want to remove the custom tier <strong>{plan.name}</strong> ($
              {Number(plan.monthlyPrice).toLocaleString("en-US")}/mo)? This action removes the tier
              from the catalog.
            </div>
          </div>

          {enrolledTenants.length > 0 ? (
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
                {enrolledTenants.length}{" "}
                {enrolledTenants.length === 1 ? "tenant is" : "tenants are"} currently assigned to
                this tier
              </div>
              <label
                className="form-label"
                style={{
                  fontSize: "12px",
                  color: "var(--text-muted)",
                  display: "block",
                  marginBottom: "6px",
                }}
              >
                Reassign affected tenant{enrolledTenants.length === 1 ? "" : "s"} to:
              </label>
              <select
                className="form-select"
                value={fallbackKey}
                onChange={(e) => setFallbackKey(e.target.value)}
                style={{ width: "100%" }}
              >
                {remainingPlans.map((p) => (
                  <option key={p.id} value={p.key}>
                    {p.name} (${Number(p.monthlyPrice).toLocaleString("en-US")}/mo)
                  </option>
                ))}
              </select>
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
          <button type="button" className="btn btn-danger" onClick={handleConfirmDelete}>
            <QrewIcon name="trash" />
            <span>Remove Custom Tier</span>
          </button>
        </div>
      </div>
    </>
  );
}
